import { body, handle, HttpError, requireApproved, str, uuid } from "@/lib/server/auth";
import { assertChannelAccess, MESSAGE_COLUMNS } from "@/lib/server/chat";
import { db } from "@/lib/server/db";
import { notifyMessage, safely } from "@/lib/server/push";
import { after } from "next/server";

/** Latest 50 messages (or 50 before ?before=ISO), oldest first. */
export const GET = handle(async (req: Request, ctx: RouteContext<"/api/channels/[id]/messages">) => {
  const me = await requireApproved();
  const id = uuid((await ctx.params).id);
  await assertChannelAccess(me.id, id);
  const before = new URL(req.url).searchParams.get("before");
  const beforeTs = before && !Number.isNaN(Date.parse(before)) ? before : null;
  const rows = await db().query(
    `select * from (
       select ${MESSAGE_COLUMNS} from messages
       where channel_id = $1 and deleted_at is null and ($2::timestamptz is null or created_at < $2)
       order by created_at desc limit 50
     ) t order by created_at`,
    [id, beforeTs],
  );
  return { messages: rows, hasMore: rows.length === 50 };
});

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/channels/[id]/messages">) => {
  const me = await requireApproved();
  const id = uuid((await ctx.params).id);
  await assertChannelAccess(me.id, id);
  const text = str((await body(req)).body, "Message", { required: true, max: 4000 });
  if (me.role === "intern") {
    const [ch] = await db()`select name from channels where id = ${id}`;
    if (ch?.name === "announcements") throw new HttpError(403, "Only mentors and admins can post announcements");
  }
  const rows = await db().query(
    `insert into messages (channel_id, user_id, body) values ($1, $2, $3) returning ${MESSAGE_COLUMNS}`,
    [id, me.id, text],
  );
  after(safely(() => notifyMessage(me, id, text)));
  return { message: rows[0] };
});
