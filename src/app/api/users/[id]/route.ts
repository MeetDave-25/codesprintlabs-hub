import { body, handle, HttpError, requireAdmin, str, uuid } from "@/lib/server/auth";
import { db, USER_COLUMNS } from "@/lib/server/db";

const ROLES = ["intern", "mentor", "admin"];
const STATUSES = ["pending", "approved", "rejected"];

/** Admin: approve / reject, change role or title. */
export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/users/[id]">) => {
  const me = await requireAdmin();
  const id = uuid((await ctx.params).id);
  const b = await body(req);
  const role = b.role === undefined ? null : String(b.role);
  const status = b.status === undefined ? null : String(b.status);
  const title = b.title === undefined ? null : str(b.title, "Title", { max: 120 });
  if (role && !ROLES.includes(role)) throw new HttpError(400, "Invalid role");
  if (status && !STATUSES.includes(status)) throw new HttpError(400, "Invalid status");
  if (id === me.id && ((role && role !== "admin") || (status && status !== "approved"))) {
    throw new HttpError(400, "You can't remove your own admin access");
  }
  const rows = await db().query(
    `update users set role = coalesce($2::user_role, role), status = coalesce($3::user_status, status),
            title = coalesce($4, title)
     where id = $1 returning ${USER_COLUMNS}`,
    [id, role, status, title],
  );
  if (!rows[0]) throw new HttpError(404, "User not found");
  return { user: rows[0] };
});

export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/users/[id]">) => {
  const me = await requireAdmin();
  const id = uuid((await ctx.params).id);
  if (id === me.id) throw new HttpError(400, "You can't delete yourself");
  await db()`delete from users where id = ${id}`;
  return { ok: true };
});
