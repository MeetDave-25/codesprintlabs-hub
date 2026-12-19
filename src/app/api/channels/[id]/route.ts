import { handle, HttpError, requireAdmin, uuid } from "@/lib/auth";
import { db } from "@/lib/db";

export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/channels/[id]">) => {
  await requireAdmin();
  const id = uuid((await ctx.params).id);
  const rows = await db()`delete from channels where id = ${id} and not is_dm and name <> 'general' returning id`;
  if (!rows[0]) throw new HttpError(400, "This channel can't be deleted");
  return { ok: true };
});
