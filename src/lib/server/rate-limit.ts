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

/**
 * Anti-spam: at most `max` rows by this user in `table` over the last `seconds`.
 * `table` / `userCol` are fixed names from our code, never user input.
 */
export async function assertNotFlooding(
  table: "messages" | "tasks" | "report_comments",
  userCol: "user_id" | "created_by",
  userId: string,
  max: number,
  seconds: number,
) {
  const [row] = await db().query(
    `select count(*)::int as n from (
       select 1 from ${table} where ${userCol} = $1 and created_at > now() - make_interval(secs => $2) limit $3
     ) x`,
    [userId, seconds, max],
  );
  if (row.n >= max) throw new HttpError(429, "You're going a bit fast. Wait a moment and try again.");
}

/**
 * Anti-spam for actions that leave no row behind: log this one, refuse past `max` in `seconds`.
 */
export async function assertActionRate(kind: "reaction" | "break" | "invite", userId: string, max: number, seconds: number) {
  const [row] = await db().query(
    `with logged as (insert into rate_events (user_id, kind) values ($1, $2))
     select count(*)::int as n from rate_events where user_id = $1 and kind = $2 and at > now() - make_interval(secs => $3)`,
    [userId, kind, seconds],
  );
  if (Math.random() < 0.02) await db()`delete from rate_events where at < now() - interval '1 hour'`;
  if (row.n >= max) throw new HttpError(429, "You're going a bit fast. Wait a moment and try again.");
}
