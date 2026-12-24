import { body, handle, HttpError, requireApproved, str, uuid } from "@/lib/server/auth";
import { assertChannelAccess, MESSAGE_COLUMNS } from "@/lib/server/chat";
import { db } from "@/lib/server/db";
import { notifyMessage, safely } from "@/lib/server/push";
import { assertNotFlooding } from "@/lib/server/rate-limit";
import { after } from "next/server";

/** Latest 50 top-level messages (or 50 before ?before=ISO), oldest first. Replies live in threads. */
export const GET = handle(async (req: Request, ctx: RouteContext<"/api/channels/[id]/messages">) => {
  const me = await requireApproved();
  const id = uuid((await ctx.params).id);
  const before = new URL(req.url).searchParams.get("before");
  const beforeTs = before && !Number.isNaN(Date.parse(before)) ? before : null;
  // The access check runs alongside the fetch (one round trip, not two); the rows are only
  // returned if it passes.
  const [, rows] = await Promise.all([assertChannelAccess(me.id, id), db().query(
    `select * from (
       select ${MESSAGE_COLUMNS} from messages
       where channel_id = $1 and parent_id is null and deleted_at is null
         and ($2::timestamptz is null or created_at < $2)
       order by created_at desc limit 50
     ) t order by created_at`,
    [id, beforeTs],
  )]);
  return { messages: rows, hasMore: rows.length === 50 };
});

/** Post a message; with parent_id it's a thread reply (one level deep, same channel). */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/channels/[id]/messages">) => {
  const me = await requireApproved();
  const id = uuid((await ctx.params).id);
  await assertChannelAccess(me.id, id);
  const input = await body(req);
  const text = str(input.body, "Message", { required: true, max: 4000 });
  const parentId = input.parent_id == null || input.parent_id === "" ? null : uuid(input.parent_id);
  await assertNotFlooding("messages", "user_id", me.id, 20, 30);

  if (parentId) {
    const [p] = await db()`select channel_id, parent_id from messages where id = ${parentId} and deleted_at is null`;
    if (!p || p.channel_id !== id) throw new HttpError(404, "Thread not found");
    if (p.parent_id) throw new HttpError(400, "Reply to the thread's first message");
  } else if (me.role === "intern") {
    // Interns can't start announcements, but they can reply in an announcement's thread.
    const [ch] = await db()`select name from channels where id = ${id}`;
    if (ch?.name === "announcements") throw new HttpError(403, "Only mentors and admins can post announcements");
  }

  const rows = await db().query(
    `insert into messages (channel_id, user_id, body, parent_id) values ($1, $2, $3, $4) returning ${MESSAGE_COLUMNS}`,
    [id, me.id, text, parentId],
  );
  after(safely(() => notifyMessage(me, id, text, parentId)));
  return { message: rows[0] };
});
