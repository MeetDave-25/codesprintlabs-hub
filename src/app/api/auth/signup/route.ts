import bcrypt from "bcryptjs";
import { body, handle, HttpError, setSessionCookie, str } from "@/lib/server/auth";
import { db, USER_COLUMNS } from "@/lib/server/db";
import type { Profile } from "@/lib/types";

const COLORS = ["#6a45f5", "#ec4899", "#14b8a6", "#f59e0b", "#8b5cf6", "#ef4444", "#0ea5e9", "#22c55e"];

export const POST = handle(async (req: Request) => {
  const b = await body(req);
  const fullName = str(b.fullName, "Full name", { required: true, max: 80 });
  const email = str(b.email, "Email", { required: true, max: 200 }).toLowerCase();
  const password = typeof b.password === "string" ? b.password : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Enter a valid email");
  if (password.length < 8 || password.length > 200) throw new HttpError(400, "Password must be at least 8 characters");

  const hash = await bcrypt.hash(password, 10);
  const color = COLORS[Math.floor(Math.random() * COLORS.length)];
  // The very first account becomes an approved admin; everyone else waits for approval.
  const rows = await db().query(
    `insert into users (email, password_hash, full_name, avatar_color, role, status)
     select $1, $2, $3, $4,
            case when exists (select 1 from users) then 'intern'::user_role else 'admin'::user_role end,
            case when exists (select 1 from users) then 'pending'::user_status else 'approved'::user_status end
     on conflict do nothing
     returning ${USER_COLUMNS}`,
    [email, hash, fullName, color],
  );
  if (!rows[0]) throw new HttpError(409, "An account with this email already exists");
  const user = rows[0] as Profile;
  await setSessionCookie(user.id);
  return { user };
});
