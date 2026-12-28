import "server-only";
import { Client } from "@neondatabase/serverless";
import { MESSAGE_COLUMNS } from "./chat";
import { db } from "./db";
import { hubBeat, runningSprints, sprintFor } from "./sprints";

/**
 * Everyone with the hub open on this server shares one LISTEN connection, one heartbeat query and one
 * read per change (see /api/live). What a viewer may see is decided here, per viewer.
 */
export interface Viewer {
  id: string;
  staff: boolean;
  /** One ready-made event (see `pack`). */
  send: (event: Uint8Array) => void;
  close: () => void;
}

/** A change announced by the database. `u`: the people it belongs to (missing: could be anyone's). */
interface Change {
  t: string;
  u?: string[];
  /** False when it can't change anyone's XP (a comment on a report). */
  xp?: boolean;
  at: number;
}

const encoder = new TextEncoder();
/** An event as it goes over the wire. Packed once when everyone gets the same one. */
export const pack = (data: unknown) => encoder.encode(`data: ${JSON.stringify(data)}\n\n`);

const BEAT_MS = 25_000;
const viewers = new Set<Viewer>();
let link: { pg: Client; ready: Promise<void>; beat: ReturnType<typeof setInterval> } | null = null;
let dueTimer: ReturnType<typeof setTimeout> | undefined;

/** Recent changes, for browsers that lost their connection for a moment. */
let recent: Change[] = [];
let recentFrom = 0;

/** LISTEN needs a direct connection: Neon's pooler (PgBouncer) doesn't pass notifications. */
function directUrl() {
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return url.replace("-pooler.", ".");
}

/** Close the shared connection. Anyone still watching reconnects and catches up. */
function shutdown() {
  const old = link;
  link = null;
  if (old) {
    clearInterval(old.beat);
    clearTimeout(dueTimer);
    // Closing a connection that is still opening crashes the driver ("Sent before connected").
    old.ready.then(() => old.pg.end().catch(() => {}), () => {});
  }
  for (const v of [...viewers]) v.close();
}

function connect() {
  if (link) return link.ready;
  const pg = new Client({ connectionString: directUrl() });
  const lost = () => {
    if (link?.pg === pg) shutdown();
  };
  pg.on("error", lost);
  pg.on("end", lost);
  pg.on("notification", (n) => onNotice(n.payload));
  const ready = pg.connect().then(async () => {
    await pg.query("listen hub_events");
    recent = [];
    recentFrom = Date.now();
  });
  link = { pg, ready, beat: setInterval(() => void inOrder(() => beat()), BEAT_MS) };
  ready.catch(lost);
  return ready;
}

/** Everything is sent in the order it happened. */
let queue: Promise<unknown> = Promise.resolve();
function inOrder(job: () => Promise<unknown>) {
  queue = queue.then(job).catch((err) => console.error("live update failed", err));
  return queue;
}

// ---------- Heartbeat ----------------------------------------------------

/**
 * Runs a query on the shared connection itself. No answer means it died without telling us (we'd wait
 * for changes forever): close it, so everyone reconnects.
 */
async function onLink(text: string, params: unknown[]) {
  if (!link) throw new Error("not connected");
  const { pg } = link;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const silent = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      if (link?.pg === pg) shutdown();
      reject(new Error("the live connection stopped answering"));
    }, 10_000);
  });
  try {
    return (await Promise.race([pg.query(text, params), silent])).rows as Record<string, unknown>[];
  } finally {
    clearTimeout(timer);
  }
}

let online: string[] = [];

/**
 * One query for everyone here: presence, sprint "hub open" time, and closing sprints that ran out.
 * With `only`: just this person, who arrives now (the others hear about it at the next heartbeat).
 */
async function beat(only?: string) {
  const ids = only ? [only] : [...new Set([...viewers].map((v) => v.id))];
  if (!ids.length) return;
  const r = await hubBeat(ids, onLink);
  online = r.online;
  // Blocked or no longer approved: stop their stream now. A changed role counts from here on.
  const allowed = new Map(r.people.map((p) => [p.id, p.role]));
  for (const v of [...viewers]) {
    if (!ids.includes(v.id)) continue;
    const role = allowed.get(v.id);
    v.staff = role === "admin" || role === "mentor";
    if (!role) {
      v.send(pack({ t: "blocked" }));
      v.close();
    }
  }
  if (!only) {
    const tick = pack({ t: "tick", now: new Date().toISOString(), online });
    for (const v of viewers) v.send(tick);
  }
  beatWhenDue(r.nextDue);
}

/** The next sprint runs out (in this many seconds) before the next heartbeat: be there on time. */
function beatWhenDue(seconds: number | null) {
  clearTimeout(dueTimer);
  if (link && seconds !== null && seconds * 1000 < BEAT_MS) dueTimer = setTimeout(() => void inOrder(() => beat()), seconds * 1000 + 250);
}

// ---------- Changes ------------------------------------------------------

const messageIds = new Set<string>();
let changes: Change[] = [];

function onNotice(payload?: string) {
  let ev: { t?: string; id?: string; u?: unknown; xp?: boolean };
  try {
    ev = JSON.parse(payload ?? "{}");
  } catch {
    return;
  }
  if (ev.t === "message" && ev.id) {
    messageIds.add(ev.id);
    void inOrder(sendMessages);
  } else if (ev.t) {
    // One action often makes several notices: collect them for a moment, then read and send once.
    if (!changes.length) setTimeout(() => void inOrder(sendChanges), 80);
    changes.push({ t: ev.t, u: Array.isArray(ev.u) ? (ev.u as string[]) : undefined, xp: ev.xp, at: Date.now() });
  }
}

/** New or changed messages: read once, sent only to people who can see that conversation. */
async function sendMessages() {
  const ids = [...messageIds];
  messageIds.clear();
  if (!ids.length) return; // an earlier round already took them
  try {
    const rows = await db().query(
      `select ${MESSAGE_COLUMNS}, ch.is_dm, array(select m.user_id::text from channel_members m where m.channel_id = ch.id) as members
       from messages join channels ch on ch.id = messages.channel_id
       where messages.id = any($1::uuid[]) order by messages.updated_at`,
      [ids],
    );
    for (const { is_dm, members, ...m } of rows) {
      const isPublic = is_dm === false;
      const event = pack({ t: "message", m });
      for (const v of viewers) if (isPublic || (members as string[]).includes(v.id)) v.send(event);
    }
  } catch (err) {
    shutdown(); // browsers reconnect and ask for what they missed
    throw err;
  }
}

/** What one change means for one viewer: which data to load again, and whether it's their own. */
function forViewer(c: Change, v: Viewer): { t: string; mine: boolean }[] {
  const mine = !c.u || c.u.includes(v.id);
  const out: { t: string; mine: boolean }[] = [];
  // Interns only ever see their own reports and tasks, so other people's are no news to them.
  if (c.t === "reports" || c.t === "tasks") {
    if (mine || v.staff) out.push({ t: c.t, mine });
  } else if (c.t === "channels") {
    if (mine) out.push({ t: c.t, mine });
  } else out.push({ t: c.t, mine });
  if ((c.t === "reports" && c.xp !== false) || c.t === "kudos") out.push({ t: "xp", mine: !!c.u && mine });
  return out;
}

/** Several changes at once become one event per kind. */
function merged(list: Change[], v: Viewer) {
  const kinds = new Map<string, { t: string; mine: boolean; at: number }>();
  for (const c of list) {
    for (const e of forViewer(c, v)) {
      const had = kinds.get(e.t);
      kinds.set(e.t, { t: e.t, mine: e.mine || !!had?.mine, at: Math.max(c.at, had?.at ?? 0) });
    }
  }
  return [...kinds.values()];
}

async function sendChanges() {
  const list = changes;
  changes = [];
  recent.push(...list);
  if (recent.length > 500) {
    recentFrom = recent[recent.length - 401].at;
    recent = recent.slice(-400);
  }
  if (list.some((c) => c.t === "users")) await beat(); // someone may just have been blocked, or got another role
  // Who is sprinting goes along with the news, so nobody has to ask for it.
  const running = list.some((c) => c.t === "sprints") ? await runningSprints().catch(() => null) : null;
  // Just continued after a break with only seconds left, for example.
  if (running) beatWhenDue(running.reduce((min: number | null, s) => (s.due_in !== null && (min === null || s.due_in < min) ? s.due_in : min), null));
  const now = new Date().toISOString();
  for (const v of viewers) {
    for (const e of merged(list, v)) {
      v.send(pack(e.t === "sprints" && running ? { ...e, now, live: running.map((s) => sprintFor(s, v)) } : e));
    }
  }
}

// ---------- Joining ------------------------------------------------------

/**
 * Start sending to this viewer. Returns what they need to know first: who is online, and which kinds
 * of data changed since `since` (null: we weren't listening then, so anything may have).
 */
export async function join(v: Viewer, since: number | null) {
  await connect();
  const known = [...viewers].some((x) => x.id === v.id);
  viewers.add(v);
  // New here: count them as present now, not at the next heartbeat (time away from a sprint is measured).
  if (!known || !online.includes(v.id)) await beat(v.id);
  const from = since === null ? null : since - 3000;
  return {
    online,
    changed: from !== null && from >= recentFrom ? merged(recent.filter((c) => c.at >= from), v).map((e) => e.t) : null,
  };
}

export function leave(v: Viewer) {
  viewers.delete(v);
  if (!viewers.size) shutdown();
}
