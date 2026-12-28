import "server-only";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";

/**
 * Read-only access to the main website's database (codesprintlabs.com, Laravel).
 * The hub never writes here: it only checks who exists and whose internship is approved.
 *
 * Tables used:
 *   users               (id, name, email, password [bcrypt $2y$/$2b$], role 'student'|'admin', status 'active'|…)
 *   enrollment_requests ("userId" text → users.id, status 'pending'|'approved'|'rejected',
 *                        "withdrawalStatus", "internshipTitle", "approvedAt")
 */

let _sql: NeonQueryFunction<false, false> | null = null;

export function mainSiteConfigured(): boolean {
  return !!process.env.MAIN_DATABASE_URL;
}

export function mainDb(): NeonQueryFunction<false, false> {
  if (!_sql) {
    const url = process.env.MAIN_DATABASE_URL;
    if (!url) throw new Error("MAIN_DATABASE_URL is not set");
    _sql = neon(url);
  }
  return _sql;
}

export interface MainAccount {
  id: string; // users.id (bigint) as text
  name: string;
  email: string;
  role: string; // 'student' | 'admin'
  status: string; // 'active' | …
  passwordHash: string;
}

export interface MainAccess {
  allowed: boolean;
  /** Hub role to give a newly linked account. */
  hubRole: "admin" | "intern";
  /** Title of the approved internship(s), e.g. "Web Development Internship". */
  internshipTitle: string;
  /** Human-readable reason when not allowed. */
  reason: string;
}

export async function findMainAccountByEmail(email: string): Promise<MainAccount | null> {
  const rows = await mainDb()`
    select id::text as id, coalesce(name, '') as name, email, coalesce(password, '') as password_hash,
           coalesce(role, 'student') as role, coalesce(status, 'active') as status
    from users where lower(email) = lower(${email}) limit 1`;
  const r = rows[0];
  return r
    ? { id: r.id, name: r.name, email: r.email, role: r.role, status: r.status, passwordHash: r.password_hash }
    : null;
}

export async function findMainAccountById(id: string): Promise<MainAccount | null> {
  const rows = await mainDb()`
    select id::text as id, coalesce(name, '') as name, email, coalesce(password, '') as password_hash,
           coalesce(role, 'student') as role, coalesce(status, 'active') as status
    from users where id = ${id}::bigint limit 1`;
  const r = rows[0];
  return r
    ? { id: r.id, name: r.name, email: r.email, role: r.role, status: r.status, passwordHash: r.password_hash }
    : null;
}

/** Laravel stores bcrypt as $2y$ — the same algorithm as $2b$. */
export async function verifyMainPassword(account: MainAccount, password: string): Promise<boolean> {
  if (!account.passwordHash.startsWith("$2")) return false; // social-login accounts have no password
  try {
    return await bcrypt.compare(password, account.passwordHash);
  } catch {
    return false;
  }
}

/** "Approved" on the website, including students who asked for completion or finished. */
export const ENROLLED = new Set(["approved", "completion_requested", "completed"]);

/**
 * Who may use the hub:
 *  - main-site admins, and
 *  - active students with at least one APPROVED internship enrollment that was not withdrawn.
 *    Asking for completion, or finishing, keeps access.
 */
export async function checkMainAccess(account: MainAccount): Promise<MainAccess> {
  if (account.status !== "active") {
    return { allowed: false, hubRole: "intern", internshipTitle: "", reason: "Your codesprintlabs.com account is not active." };
  }
  if (account.role === "admin") {
    return { allowed: true, hubRole: "admin", internshipTitle: "", reason: "" };
  }

  const rows = await mainDb()`
    select coalesce(nullif(e."internshipTitle", ''), i.title, '') as title, e.status,
           coalesce(e."withdrawalStatus", '') as withdrawal
    from enrollment_requests e
    left join internships i on i.id::text = e."internshipId"
    where e."userId" = ${account.id}
    order by e."approvedAt" desc nulls last, e.created_at desc`;
  const approved = rows.filter((r) => ENROLLED.has(r.status) && r.withdrawal !== "approved");

  if (approved.length) {
    return {
      allowed: true,
      hubRole: "intern",
      internshipTitle: approved.map((r) => r.title).filter(Boolean).join(", ").slice(0, 120),
      reason: "",
    };
  }
  const pending = rows.some((r) => r.status === "pending");
  return {
    allowed: false,
    hubRole: "intern",
    internshipTitle: "",
    reason: pending
      ? "Your internship application is still pending approval on codesprintlabs.com."
      : rows.length
        ? "You don't have an approved internship on codesprintlabs.com."
        : "You haven't enrolled in an internship on codesprintlabs.com yet.",
  };
}

/** Everyone who may use the hub right now (same rules as checkMainAccess), for picking a teammate. */
export async function listWebsiteTeam(): Promise<{ id: string; name: string; title: string }[]> {
  const rows = await mainDb()`
    select u.id::text as id, coalesce(u.name, '') as name,
           case when u.role = 'admin' then 'CodeSprint Labs team' else coalesce(e.title, '') end as title
    from users u
    left join lateral (
      select string_agg(distinct coalesce(nullif(r."internshipTitle", ''), i.title), ', ') as title, count(*) as n
      from enrollment_requests r left join internships i on i.id::text = r."internshipId"
      where r."userId" = u.id::text and r.status = any(${[...ENROLLED]})
        and coalesce(r."withdrawalStatus", '') <> 'approved'
    ) e on true
    where coalesce(u.status, 'active') = 'active' and (u.role = 'admin' or e.n > 0)
    order by u.name`;
  return rows as { id: string; name: string; title: string }[];
}

/** Of these website accounts, the active ones with an approved internship: the only people we may invite. */
export async function findInvitees(ids: string[]): Promise<{ id: string; name: string; email: string; internship: string }[]> {
  const rows = await mainDb()`
    select distinct on (u.id) u.id::text as id, coalesce(u.name, '') as name, u.email,
           coalesce(nullif(e."internshipTitle", ''), i.title, '') as internship
    from users u
    join enrollment_requests e on e."userId" = u.id::text and e.status = 'approved' and coalesce(e."withdrawalStatus", '') <> 'approved'
    left join internships i on i.id::text = e."internshipId"
    where u.id::text = any(${ids}) and coalesce(u.status, 'active') = 'active' and coalesce(u.email, '') <> ''
    order by u.id, e.created_at desc`;
  return rows as { id: string; name: string; email: string; internship: string }[];
}

export interface WebsiteEnrollment {
  id: string;
  user_id: string;
  name: string;
  email: string;
  phone: string;
  college: string;
  course: string;
  internship: string;
  domain: string;
  status: string; // pending | approved | rejected | withdrawn
  withdrawn: boolean;
  applied_at: string;
  approved_at: string | null;
  start_date: string | null;
  end_date: string | null;
}

/** Enrollment list for the hub's Members page (mentors/admins only). */
export async function listWebsiteEnrollments(): Promise<WebsiteEnrollment[]> {
  const rows = await mainDb()`
    select e.id::text as id, coalesce(e."userId", '') as user_id,
           coalesce(u.name, e."studentName", '') as name, coalesce(u.email, e."studentEmail", '') as email,
           coalesce(e."studentPhone", '') as phone,
           coalesce(nullif(e."studentCollegeName", ''), nullif(e."studentUniversity", ''), nullif(e."organizationName", ''), '') as college,
           coalesce(e."studentCourse", '') as course,
           coalesce(nullif(e."internshipTitle", ''), i.title, '') as internship, coalesce(e."internshipDomain", '') as domain,
           coalesce(e.status, 'pending') as status,
           (coalesce(e."withdrawalStatus", '') = 'approved' or e.status = 'withdrawn') as withdrawn,
           e.created_at as applied_at, e."approvedAt" as approved_at,
           e."startDate" as start_date, coalesce(e."endDate", e."plannedEndDate") as end_date
    from enrollment_requests e
    left join users u on u.id::text = e."userId"
    left join internships i on i.id::text = e."internshipId"
    order by e.created_at desc
    limit 500`;
  return rows as WebsiteEnrollment[];
}
