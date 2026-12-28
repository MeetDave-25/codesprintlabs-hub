/**
 * Small fetch wrapper for the browser: JSON in, JSON out, throws on error.
 *
 * GET responses are also kept in a cache (memory + localStorage), so a screen can paint
 * instantly from what it showed last time (`cached(path)`) while the fresh copy loads.
 * The cache belongs to one account: it's wiped on sign-out, on 401 and when someone
 * else signs in on this device.
 */

const PREFIX = "hub-cache:v1:";
const OWNER = "hub-cache:owner";
const MAX_BYTES = 400_000; // don't store huge responses
const NO_CACHE = ["/api/sync", "/api/live", "/api/auth"];
const memory = new Map<string, unknown>();
const fetchedAt = new Map<string, number>(); // when each path last arrived fresh (this page load)

/** True once a day per `name` + `value` on this device and account (forgotten on sign-out). */
export function dueToday(name: string, value: string) {
  const now = `${value}@${new Date().toDateString()}`;
  if (cached<string>(`once:${name}`) === now) return false;
  memory.set(`once:${name}`, now);
  persist(`once:${name}`, now);
  return true;
}

/** The live stream is up, so we hear about every change: what we have stays current until it says otherwise. */
let live = false;
export function setLiveUp(up: boolean) {
  live = up;
  if (!up) fetchedAt.clear();
}
export const isLiveUp = () => live;

/** Which answers each kind of change makes old. */
const AFFECTS: Record<string, string[]> = {
  tasks: ["/api/tasks"],
  reports: ["/api/reports"],
  mySprint: ["/api/sprints", "/api/reports", "/api/tasks"], // tracked time is part of all three
  sprints: ["/api/sprints", "/api/reports", "/api/tasks"],
  xp: ["/api/gamification"],
  kudos: ["/api/kudos"],
  channels: ["/api/channels"],
  users: ["/api/users", "/api/gamification", "/api/kudos", "/api/website/enrollments"],
};
let newestChange = 0; // server time (ms) of the newest change we know of

/** The live stream said this kind of data changed (at server time `at`): the next `load` asks again. */
export function outdated(kind: string, at = 0) {
  newestChange = Math.max(newestChange, at);
  const hit = (path: string) => (AFFECTS[kind] ?? []).some((p) => path === p || path.startsWith(`${p}?`) || path.startsWith(`${p}/`));
  // Channel lists only: conversations are kept current message by message.
  for (const path of fetchedAt.keys()) if (hit(path) && !path.includes("/messages")) fetchedAt.delete(path);
  // An answer still on its way may be from before the change: don't share it with the next one asking.
  for (const path of inFlight.keys()) if (hit(path)) inFlight.delete(path);
}
/** Sprints count toward XP: next time a page needs the leaderboard, it asks again. */
export const xpOutdated = (at?: number) => outdated("xp", at);

const LOAD_MS = 5 * 60_000;
/** GET for a screen: what we have if it's still current (see setLiveUp), otherwise the server's answer. */
export function load<T>(path: string): Promise<T> {
  if (live && isFresh(path, LOAD_MS) && memory.has(path)) return Promise.resolve(memory.get(path) as T);
  return api<T>(path);
}

const storage = () => (typeof window === "undefined" ? null : window.localStorage);

const inFlight = new Map<string, Promise<unknown>>();

export function api<T = unknown>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const method = init?.method ?? (init?.body !== undefined ? "POST" : "GET");
  if (method !== "GET") return request<T>(path, method, init);
  // Two screens asking for the same thing at the same moment share one request.
  const pending = inFlight.get(path);
  if (pending) return pending as Promise<T>;
  const p: Promise<T> = request<T>(path, method, init).finally(() => {
    if (inFlight.get(path) === p) inFlight.delete(path);
  });
  inFlight.set(path, p);
  return p;
}

async function request<T>(path: string, method: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: {
      ...(init?.body !== undefined && { "Content-Type": "application/json" }),
      // The server may answer with a leaderboard up to 45 s old, but not older than this.
      ...(newestChange && path === "/api/gamification" && { "X-Hub-After": String(newestChange) }),
    },
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    clearApiCache();
    if (typeof window !== "undefined" && window.location.pathname.startsWith("/hub")) window.location.href = "/login";
  }
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  if (method === "GET") remember(path, data);
  // I changed something: ask again for everything (chat keeps itself current).
  else if (!/^\/api\/(channels\/|messages\/|notifications)/.test(path)) {
    fetchedAt.clear();
    newestChange = Math.max(newestChange, Date.parse(res.headers.get("date") ?? "") + 1000 || 0);
  }
  return data as T;
}

/** What `path` returned last time, if we still have it. */
export function cached<T>(path: string): T | undefined {
  if (memory.has(path)) return memory.get(path) as T;
  try {
    const raw = storage()?.getItem(PREFIX + path);
    if (!raw) return undefined;
    const data = JSON.parse(raw) as T;
    memory.set(path, data);
    return data;
  } catch {
    return undefined;
  }
}

function remember(path: string, data: unknown) {
  if (NO_CACHE.some((p) => path.startsWith(p))) return;
  memory.set(path, data);
  fetchedAt.set(path, Date.now());
  persist(path, data);
}

/** Unsent text (e.g. today's report), kept on this device until it's sent or the person signs out. */
export function saveDraft(key: string, data: unknown) {
  memory.set(`draft:${key}`, data);
  persist(`draft:${key}`, data);
}
export const loadDraft = <T,>(key: string) => cached<T>(`draft:${key}`);

function persist(path: string, data: unknown) {
  const s = storage();
  if (!s) return;
  let raw: string;
  try {
    raw = JSON.stringify(data);
  } catch {
    return;
  }
  if (raw.length > MAX_BYTES) return;
  try {
    s.setItem(PREFIX + path, raw);
  } catch {
    // Storage full: drop the cached conversations (the bulkiest part) and try once more.
    try {
      for (const key of Object.keys(s)) if (key.startsWith(`${PREFIX}/api/channels/`) || key.startsWith(`${PREFIX}/api/messages/`)) s.removeItem(key);
      s.setItem(PREFIX + path, raw);
    } catch {
      // blocked (private mode): the memory cache still works
    }
  }
}

/** Change a cached response in place (e.g. a live message), if we have it. */
export function updateCached<T>(path: string, change: (data: T) => T) {
  const current = cached<T>(path);
  if (current === undefined) return;
  const next = change(current);
  if (next === current) return;
  memory.set(path, next);
  persist(path, next);
}

/** Has `path` arrived fresh in the last `ms` (this page load)? */
export function isFresh(path: string, ms = 30_000) {
  return Date.now() - (fetchedAt.get(path) ?? 0) < ms;
}

/** Warm the cache for screens the user is likely to open next (errors ignored). */
export function prefetch(paths: string[]) {
  for (const p of paths) {
    if (isFresh(p)) continue; // a screen just loaded it
    api(p).catch(() => {});
  }
}

/** Make sure the cache belongs to this account; wipe it if someone else signed in. */
export function claimApiCache(userId: string) {
  const s = storage();
  if (!s) return;
  if (s.getItem(OWNER) !== userId) {
    clearApiCache();
    s.setItem(OWNER, userId);
  }
}

export function clearApiCache() {
  newestChange = 0;
  memory.clear();
  fetchedAt.clear();
  const s = storage();
  if (!s) return;
  try {
    for (const key of Object.keys(s)) if (key.startsWith(PREFIX) || key === OWNER) s.removeItem(key);
  } catch {
    // ignore
  }
}
