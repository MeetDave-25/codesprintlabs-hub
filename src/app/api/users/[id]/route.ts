import { body, forgetUser, handle, HttpError, requireAdmin, str, uuid } from "@/lib/server/auth";
import { db, USER_COLUMNS } from "@/lib/server/db";
import { checkMainAccess, findMainAccountById } from "@/lib/server/main-site";

const ROLES = ["intern", "mentor", "admin"];

/**
 * Admin: change role or title, and block / unblock hub access.
 * Internship approval itself happens on codesprintlabs.com:
 *  - status "rejected"  → block this person in the hub (the website can't override it)
 *  - status "approved"  → unblock; for website-linked people the website decides again right away
 */
export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/users/[id]">) => {
  const me = await requireAdmin();
  const id = uuid((await ctx.params).id);
  const b = await body(req);
  const role = b.role === undefined ? null : String(b.role);
  const title = b.title === undefined ? null : str(b.title, "Title", { max: 120 });
  let status = b.status === undefined ? null : String(b.status);
  if (role && !ROLES.includes(role)) throw new HttpError(400, "Invalid role");
  if (status && status !== "approved" && status !== "rejected") throw new HttpError(400, "Invalid status");
  if (id === me.id && ((role && role !== "admin") || status === "rejected")) {
    throw new HttpError(400, "You can't remove your own admin access");
  }

  if (status === "approved") {
    const [u] = await db()`select main_user_id::text as main_user_id from users where id = ${id}`;
    if (!u) throw new HttpError(404, "User not found");
    if (u.main_user_id) {
      const account = await findMainAccountById(u.main_user_id);
      const access = account ? await checkMainAccess(account) : null;
      status = access?.allowed ? "approved" : "pending";
    }
  }

  const rows = await db().query(
    `update users set role = coalesce($2::user_role, role), status = coalesce($3::user_status, status),
            title = coalesce($4, title), main_checked_at = case when $3::text is null then main_checked_at else now() end
     where id = $1 returning ${USER_COLUMNS}, (main_user_id is not null) as linked`,
    [id, role, status, title],
  );
  forgetUser(id);
  if (!rows[0]) throw new HttpError(404, "User not found");
  return { user: rows[0] };
});

export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/users/[id]">) => {
  const me = await requireAdmin();
  const id = uuid((await ctx.params).id);
  if (id === me.id) throw new HttpError(400, "You can't delete yourself");
  await db()`delete from users where id = ${id}`;
  forgetUser(id);
  return { ok: true };
});
