import { handle, HttpError, requireApproved, uuid } from "@/lib/server/auth";
import { db } from "@/lib/server/db";

/**
 * Submitted reports are locked, so only an admin can delete one. That is also how a
 * report is "reopened": once it's deleted, the intern can submit that day again (today only).
 */
export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/reports/[id]">) => {
  const me = await requireApproved();
  if (me.role !== "admin") throw new HttpError(403, "Submitted reports can't be deleted. Ask an admin.");
  const id = uuid((await ctx.params).id);
  const rows = await db().query(`delete from daily_reports where id = $1 returning id`, [id]);
  if (!rows[0]) throw new HttpError(404, "Report not found");
  return { ok: true };
});
