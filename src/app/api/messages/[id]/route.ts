import { body, handle, HttpError, requireApproved, str, uuid } from "@/lib/server/auth";
import { MESSAGE_COLUMNS } from "@/lib/server/chat";
import { db } from "@/lib/server/db";

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/messages/[id]">) => {
  const me = await requireApproved();
  const id = uuid((await ctx.params).id);
  const text = str((await body(req)).body, "Message", { required: true, max: 4000 });
  const rows = await db().query(
    `update messages set body = $3, edited_at = now()
     where id = $1 and user_id = $2 and deleted_at is null returning ${MESSAGE_COLUMNS}`,
    [id, me.id, text],
  );
  if (!rows[0]) throw new HttpError(404, "Message not found");
  return { message: rows[0] };
});

export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/messages/[id]">) => {
  const me = await requireApproved();
  const id = uuid((await ctx.params).id);
  const rows = await db().query(
    `update messages set deleted_at = now()
     where id = $1 and deleted_at is null and (user_id = $2 or $3) returning id`,
    [id, me.id, me.role === "admin"],
  );
  if (!rows[0]) throw new HttpError(404, "Message not found");
  return { ok: true };
});
