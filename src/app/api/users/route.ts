import { handle, isStaff, requireApproved } from "@/lib/server/auth";
import { db, USER_COLUMNS } from "@/lib/server/db";

/** Everyone approved sees approved members; mentors/admins also see pending & blocked accounts. */
export const GET = handle(async () => {
  const me = await requireApproved();
  const cols = `${USER_COLUMNS}, (main_user_id is not null) as linked`;
  const rows = isStaff(me)
    ? await db().query(`select ${cols} from users order by full_name`)
    : await db().query(`select ${cols} from users where status = 'approved' order by full_name`);
  return { users: rows };
});
