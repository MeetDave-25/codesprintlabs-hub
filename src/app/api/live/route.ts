import { Client } from "@neondatabase/serverless";
import { HttpError, requireApproved } from "@/lib/server/auth";
import { CAN_SEE_CHANNEL, MESSAGE_COLUMNS } from "@/lib/server/chat";
import { db } from "@/lib/server/db";
import { finishDueSprints, sprintSeen } from "@/lib/server/sprints";

/**
 * Real-time stream (Server-Sent Events). The database announces every change on
 * the `hub_events` channel (see db/schema.sql); this LISTENs and forwards it:
 *
 *   {t:"message", m}   a message I can see was created, edited or deleted
 *   {t:"tasks"|"reports"|"channels"|"users"}   re-fetch that kind of data
 *   {t:"ready"|"tick", now, online}   cursor to pass back as ?since= on reconnect,
 *                                     plus who has the hub open right now (presence)
 *
 * A stream lives a few minutes (serverless limit); the browser reconnects with
 * ?since= and gets anything it missed, so nothing is lost in between.
 */
export const maxDuration = 300;

const STREAM_MS = 270_000;
const HEARTBEAT_MS = 25_000;

/** LISTEN needs a direct connection: Neon's pooler (PgBouncer) doesn't pass notifications. */
function directUrl() {
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return url.replace("-pooler.", ".");
}

/** Mark me as here, and list everyone seen in the last ~70 s (a stream heartbeats every 25 s). */
async function presence(userId: string) {
  const rows = await db()`
    with up as (
      insert into presence (user_id, last_seen) values (${userId}, now())
      on conflict (user_id) do update set last_seen = now()
    )
    select user_id from presence where last_seen > now() - interval '70 seconds'`;
  const online = rows.map((r) => r.user_id as string);
  return online.includes(userId) ? online : [...online, userId];
}

async function visibleMessages(userId: string, where: string, param: string) {
  return db().query(
    `select ${MESSAGE_COLUMNS} from messages where ${where} and ${CAN_SEE_CHANNEL("messages.channel_id")}
     order by updated_at limit 500`,
    [userId, param],
  );
}

export async function GET(req: Request) {
  let me;
  try {
    me = await requireApproved();
  } catch (err) {
    if (err instanceof HttpError) return Response.json({ error: err.message }, { status: err.status });
    throw err;
  }
  const userId = me.id;
  const since = new URL(req.url).searchParams.get("since");

  const pg = new Client({ connectionString: directUrl() });
  const encoder = new TextEncoder();
  let closed = false;
  let cleanup = () => {};
  // Closing a connection that is still opening crashes the driver ("Sent before connected"),
  // so always wait for the connect attempt to settle before ending it.
  let connecting: Promise<unknown> = Promise.resolve();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (data: unknown) => {
        if (!closed) controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };
      let queue = Promise.resolve(); // keep events in order
      const tick = async (t: "tick" | "ready") => {
        const now = new Date().toISOString();
        const online = await presence(userId).catch(() => null);
        send(online ? { t, now, online } : { t, now });
        // Hub open = my running sprint keeps earning XP.
        sprintSeen(userId).catch(() => {}).then(finishDueSprints).catch(() => {}); // timers that ran out while nobody was looking
      };
      const heartbeat = setInterval(() => {
        queue = queue.then(() => tick("tick")).catch(() => {});
      }, HEARTBEAT_MS);
      const end = setTimeout(() => cleanup(), STREAM_MS);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        clearTimeout(end);
        req.signal.removeEventListener("abort", cleanup);
        connecting.then(
          () => pg.end().catch(() => {}),
          () => {}, // never connected: nothing to close
        );
        try {
          controller.close();
        } catch {
          // already closed by the client
        }
      };
      req.signal.addEventListener("abort", cleanup);

      try {
        pg.on("error", cleanup);
        pg.on("notification", (n) => {
          let ev: { t?: string; id?: string };
          try {
            ev = JSON.parse(n.payload ?? "{}");
          } catch {
            return;
          }
          queue = queue.then(async () => {
            if (closed) return;
            if (ev.t === "message" && ev.id) {
              const [m] = await visibleMessages(userId, "id = $2::uuid", ev.id);
              if (m) send({ t: "message", m });
            } else if (ev.t) {
              send({ t: ev.t });
            }
          }).catch(() => {});
        });
        if (closed) return; // the browser left before we even started
        connecting = pg.connect();
        await connecting;
        if (closed) return;
        await pg.query("listen hub_events");

        // Catch up on anything that changed while this browser was disconnected.
        if (since && !Number.isNaN(Date.parse(since))) {
          const missed = await visibleMessages(userId, "updated_at > $2::timestamptz - interval '3 seconds'", since);
          for (const m of missed) send({ t: "message", m });
        }
        await tick("ready");
      } catch (err) {
        console.error("live stream failed", err);
        cleanup();
      }
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
