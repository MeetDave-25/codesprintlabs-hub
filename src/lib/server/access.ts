import "server-only";
import { after } from "next/server";
import { db, USER_COLUMNS } from "./db";
import { checkMainAccess, findMainAccountById, type MainAccess, type MainAccount } from "./main-site";
import type { Profile } from "../types";

/**
 * Hub user status, now driven by the main website:
 *   approved → internship approved on codesprintlabs.com (or website admin)
 *   pending  → not (or no longer) approved on codesprintlabs.com
 *   rejected → blocked by a hub admin (the website can't override this)
 */

const COLORS = ["#6a45f5", "#ec4899", "#14b8a6", "#f59e0b", "#8b5cf6", "#ef4444", "#0ea5e9", "#22c55e"];
const RECHECK_MS = 10 * 60 * 1000; // re-check the website at most every 10 minutes per user
const PENDING_RECHECK_MS = 15 * 1000; // people waiting for approval: they press "Check again"

/** Create or update the hub account for a website account that just signed in. */
export async function linkMainAccount(account: MainAccount, access: MainAccess): Promise<Profile> {
  const color = COLORS[Math.floor(Math.random() * COLORS.length)];
  const status = access.allowed ? "approved" : "pending";
  // Match an existing hub account by website id first, then by email (accounts made before linking).
  const rows = await db().query(
    `with existing as (
       select id from users where main_user_id = $1::bigint
       union all
       select id from users where main_user_id is null and lower(email) = lower($2)
       limit 1
     ),
     updated as (
       update users u set
         main_user_id = $1::bigint,
         main_checked_at = now(),
         email = $2,
         full_name = case when u.full_name = '' then $3 else u.full_name end,
         title = case when u.title = '' then $6 else u.title end,
         -- a hub admin's block ("rejected") always wins over the website
         status = case when u.status = 'rejected' then u.status else $5::user_status end,
         -- website admins are always hub admins; otherwise keep the role set in the hub
         role = case when $4 = 'admin' then 'admin'::user_role else u.role end
       where u.id in (select id from existing)
       returning ${USER_COLUMNS.split(", ").map((c) => "u." + c).join(", ")}
     ),
     inserted as (
       insert into users (email, password_hash, full_name, role, status, title, avatar_color, main_user_id, main_checked_at)
       select $2, '!website-login', $3, $4::user_role, $5::user_status, $6, $7, $1::bigint, now()
       where not exists (select 1 from existing)
       returning ${USER_COLUMNS}
     )
     select * from updated union all select * from inserted`,
    [account.id, account.email.toLowerCase(), account.name || account.email.split("@")[0], access.hubRole, status, access.internshipTitle, color],
  );
  return rows[0] as Profile;
}

/**
 * Re-check a linked user against the website (throttled), so that withdrawn or
 * revoked internships lose access without waiting for the 30-day session to end.
 * If the website database can't be reached, the current status is kept.
 */
export async function refreshAccess(user: Profile & { main_user_id: string | null; main_checked_at: string | null }): Promise<Profile> {
  if (!user.main_user_id || !process.env.MAIN_DATABASE_URL || user.status === "rejected") return user;
  const checkedAgo = user.main_checked_at ? Date.now() - new Date(user.main_checked_at).getTime() : Infinity;
  // Waiting for approval: nothing to show them yet, so check right now and use the answer.
  if (user.status === "pending") {
    if (checkedAgo < PENDING_RECHECK_MS) return user;
    return { ...user, ...(await recheckWebsite(user, PENDING_RECHECK_MS)) };
  }
  if (checkedAgo < RECHECK_MS) return user;
  // The website database is far away: check it after this response is sent, so nobody waits.
  // The result applies from the next request on.
  after(() => recheckWebsite(user));
  return user;
}

async function recheckWebsite(
  user: Profile & { main_user_id: string | null; main_checked_at: string | null },
  every = RECHECK_MS,
): Promise<Pick<Profile, "status" | "role" | "title"> | undefined> {
  try {
    // Claim this check, so several requests at once don't all query the website.
    const claimed = await db().query(
      `update users set main_checked_at = now()
       where id = $1 and (main_checked_at is null or main_checked_at < now() - make_interval(secs => $2)) returning id`,
      [user.id, every / 1000],
    );
    if (!claimed[0]) return;
    const account = await findMainAccountById(user.main_user_id!);
    const access: MainAccess = account
      ? await checkMainAccess(account)
      : { allowed: false, hubRole: "intern", internshipTitle: "", reason: "" };
    const status = access.allowed ? "approved" : "pending";
    const role = account?.role === "admin" ? "admin" : user.role;
    const [row] = await db().query(
      `update users set status = $2::user_status, role = $3::user_role, main_checked_at = now(),
              title = case when title = '' then $4 else title end
       where id = $1 and status <> 'rejected' returning status, role, title`,
      [user.id, status, role, access.internshipTitle],
    );
    return row as Pick<Profile, "status" | "role" | "title"> | undefined;
  } catch (err) {
    console.error("Website access check failed; keeping current status", err);
  }
}
