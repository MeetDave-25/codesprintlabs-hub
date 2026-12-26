import { handle, HttpError, requireStaff, uuid } from "@/lib/server/auth";
import { db } from "@/lib/server/db";

/** Mentors/admins: remove kudos that aren't about work. The XP they gave goes away too. */
export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/kudos/[id]">) => {
  await requireStaff();
  const id = uuid((await ctx.params).id);
  const rows = await db().query(`delete from kudos where id = $1 returning id`, [id]);
  if (!rows[0]) throw new HttpError(404, "Kudos not found");
  return { ok: true };
});
