import { handle, HttpError, requireApproved, uuid } from "@/lib/server/auth";
import { MESSAGE_COLUMNS, visibleMessage } from "@/lib/server/chat";
import { db } from "@/lib/server/db";

/** A thread: its first message and every reply, oldest first. */
export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/messages/[id]/thread">) => {
  const me = await requireApproved();
  const id = uuid((await ctx.params).id);
  const m = await visibleMessage(me.id, id);
  if (m.parent_id) throw new HttpError(400, "Not the first message of a thread");
  const [parent] = await db().query(`select ${MESSAGE_COLUMNS} from messages where id = $1`, [id]);
  const replies = await db().query(
    `select ${MESSAGE_COLUMNS} from messages where parent_id = $1 and deleted_at is null order by created_at limit 500`,
    [id],
  );
  return { parent, replies };
});
