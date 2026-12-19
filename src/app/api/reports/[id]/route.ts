import { handle, HttpError, requireApproved, uuid } from "@/lib/server/auth";
import { db } from "@/lib/server/db";

export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/reports/[id]">) => {
  const me = await requireApproved();
  const id = uuid((await ctx.params).id);
  const rows = await db().query(
    `delete from daily_reports where id = $1 and (user_id = $2 or $3) returning id`,
    [id, me.id, me.role === "admin"],
  );
  if (!rows[0]) throw new HttpError(404, "Report not found");
  return { ok: true };
});
