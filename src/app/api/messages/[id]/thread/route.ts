import { handle, HttpError, requireApproved, uuid } from "@/lib/server/auth";
import { MESSAGE_COLUMNS, visibleMessage } from "@/lib/server/chat";
import { db } from "@/lib/server/db";

/** A thread: its first message and every reply, oldest first. */
export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/messages/[id]/thread">) => {
  const me = await requireApproved();
  const id = uuid((await ctx.params).id);
  // Visibility check and both reads in one go; nothing is returned unless the check passes.
  const [m, [parent], replies] = await Promise.all([
    visibleMessage(me.id, id),
    db().query(`select ${MESSAGE_COLUMNS} from messages where id = $1`, [id]),
    db().query(
      `select ${MESSAGE_COLUMNS} from messages where parent_id = $1 and deleted_at is null order by created_at limit 500`,
      [id],
    ),
  ]);
  if (m.parent_id) throw new HttpError(400, "Not the first message of a thread");
  return { parent, replies };
});
