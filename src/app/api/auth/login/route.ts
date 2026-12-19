import bcrypt from "bcryptjs";
import { body, handle, HttpError, setSessionCookie } from "@/lib/server/auth";
import { db } from "@/lib/server/db";

// Compared against when the email is unknown, so response time doesn't reveal which emails exist.
const DUMMY_HASH = "$2b$10$slHAAGuK1l2TpjtujQSykenrm0JUOV/kZzJfLgXhmYZTbi2tYE39G";

export const POST = handle(async (req: Request) => {
  const b = await body(req);
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  const password = typeof b.password === "string" ? b.password : "";
  const rows = await db()`select id, password_hash, status from users where lower(email) = ${email}`;
  const user = rows[0] as { id: string; password_hash: string; status: string } | undefined;
  const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, "Wrong email or password");
  if (user.status === "rejected") throw new HttpError(403, "This account has been deactivated. Contact an admin.");
  await setSessionCookie(user.id);
  return { ok: true };
});
