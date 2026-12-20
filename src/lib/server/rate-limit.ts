import "server-only";
import { HttpError } from "./auth";
import { db } from "./db";

/** Failed sign-ins allowed per window, before we make people wait. */
const WINDOW_MINUTES = 15;
const MAX_PER_EMAIL = 8; // guessing one person's password
const MAX_PER_IP = 30; // one machine trying many accounts

/** The visitor's IP address (Vercel puts the real client first in x-forwarded-for). */
export function clientIp(req: Request) {
  return (req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0] || "unknown").trim().slice(0, 64);
}

/** Refuse with 429 if this email or IP has failed too often recently. */
export async function assertLoginAllowed(email: string, ip: string) {
  const [row] = await db()`
    select count(*) filter (where email = ${email})::int as by_email,
           count(*) filter (where ip = ${ip})::int as by_ip
    from login_failures
    where created_at > now() - make_interval(mins => ${WINDOW_MINUTES})
      and (email = ${email} or ip = ${ip})`;
  if (row.by_email >= MAX_PER_EMAIL || row.by_ip >= MAX_PER_IP) {
    throw new HttpError(
      429,
      `Too many sign-in attempts. Please wait ${WINDOW_MINUTES} minutes and try again, or reset your password on codesprintlabs.com.`,
    );
  }
}

export async function recordLoginFailure(email: string, ip: string) {
  await db()`insert into login_failures (email, ip) values (${email}, ${ip})`;
  // Keep the table small: forget failures older than a day.
  await db()`delete from login_failures where created_at < now() - interval '1 day'`;
}

/** A successful sign-in clears that email's failures. */
export async function clearLoginFailures(email: string) {
  await db()`delete from login_failures where email = ${email}`;
}
