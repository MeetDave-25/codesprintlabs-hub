import { body, forgetUser, handle, requireUser, str } from "@/lib/server/auth";
import { db, USER_COLUMNS } from "@/lib/server/db";

export const GET = handle(async () => ({ user: await requireUser() }));

export const PATCH = handle(async (req: Request) => {
  const me = await requireUser();
  const b = await body(req);
  const fullName = str(b.full_name, "Name", { required: true, max: 80 });
  const title = str(b.title, "Title", { max: 120 });
  const rows = await db().query(
    `update users set full_name = $1, title = $2 where id = $3 returning ${USER_COLUMNS}`,
    [fullName, title, me.id],
  );
  forgetUser(me.id);
  return { user: rows[0] };
});
