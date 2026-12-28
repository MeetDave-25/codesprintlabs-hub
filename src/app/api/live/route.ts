import { HttpError, isStaff, requireApproved } from "@/lib/server/auth";
import { CAN_SEE_CHANNEL, MESSAGE_COLUMNS } from "@/lib/server/chat";
import { db } from "@/lib/server/db";
import { join, leave, pack, type Viewer } from "@/lib/server/live";

/**
 * Real-time stream (Server-Sent Events). The database announces every change on
 * the `hub_events` channel (see db/schema.sql); lib/server/live LISTENs once for everyone
 * on this server and forwards what each person may see:
 *
 *   {t:"message", m}   a message I can see was created, edited or deleted
 *   {t:"tasks"|"reports"|"channels"|"users"|"kudos"|"xp", mine, at}   load that kind of data again
 *   {t:"sprints", mine, at, now, live}   the same, with everyone sprinting right now
 *   {t:"ready"|"tick", now, online}   cursor to pass back as ?since= on reconnect,
 *                                     plus who has the hub open right now (presence).
 *                                     "ready" adds `changed`: kinds that changed since ?since=
 *                                     (null: not known)
 *   {t:"bye"}   this stream is about to end: open the next one (&renew=1), then drop this one
 *   {t:"blocked"}   I may no longer use the hub
 *
 * A stream lives a few minutes (serverless limit). Because the next one starts before it ends,
 * nothing is missed and nothing needs loading again. After a real interruption the browser
 * reconnects with ?since= and gets the messages it missed.
 */
export const maxDuration = 300;

const BYE_MS = 275_000;
const STREAM_MS = 292_000;

export async function GET(req: Request) {
  let me;
  try {
    me = await requireApproved();
  } catch (err) {
    if (err instanceof HttpError) return Response.json({ error: err.message }, { status: err.status });
    throw err;
  }
  const userId = me.id;
  const params = new URL(req.url).searchParams;
  const sinceMs = Date.parse(params.get("since") ?? "");
  const since = Number.isNaN(sinceMs) ? null : sinceMs;
  const renewing = params.get("renew") === "1";

  let closed = false;
  let close = () => {};

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const viewer: Viewer = {
        id: userId,
        staff: isStaff(me),
        send: (event) => {
          if (!closed) controller.enqueue(event);
        },
        close: () => close(),
      };
      const bye = setTimeout(() => viewer.send(pack({ t: "bye" })), BYE_MS);
      const end = setTimeout(() => close(), STREAM_MS);

      close = () => {
        if (closed) return;
        closed = true;
        clearTimeout(bye);
        clearTimeout(end);
        req.signal.removeEventListener("abort", close);
        leave(viewer);
        try {
          controller.close();
        } catch {
          // already closed by the client
        }
      };
      req.signal.addEventListener("abort", close);
      if (req.signal.aborted) close();

      try {
        const now = new Date().toISOString();
        const { online, changed } = await join(viewer, since);
        if (closed) return leave(viewer); // the browser left while we were connecting
        // Catch up on messages from while this browser was disconnected (a renewal never was).
        if (since !== null && !renewing) {
          const missed = await db().query(
            `select ${MESSAGE_COLUMNS} from messages
             where updated_at > $2::timestamptz - interval '3 seconds' and ${CAN_SEE_CHANNEL("messages.channel_id")}
             order by updated_at limit 500`,
            [userId, new Date(since).toISOString()],
          );
          for (const m of missed) viewer.send(pack({ t: "message", m }));
        }
        viewer.send(pack({ t: "ready", now, online, changed }));
      } catch (err) {
        console.error("live stream failed", err);
        close();
      }
    },
    cancel() {
      close();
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
