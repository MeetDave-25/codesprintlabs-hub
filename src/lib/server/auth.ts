import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { refreshAccess } from "./access";
import { db, USER_COLUMNS } from "./db";
import { SESSION_COOKIE, SESSION_DAYS, signSession, verifySession } from "../session";
import type { Profile } from "../types";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function setSessionCookie(userId: string) {
  const store = await cookies();
  store.set(SESSION_COOKIE, await signSession(userId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Set while a GET is answered (see handle). */
const reading = new AsyncLocalStorage<true>();
const RECENT_MS = 5000;
const recentUsers = new Map<string, { at: number; user: Promise<Profile | null> }>();

/** Someone's role, status or name was changed here: the next request reads it again. */
export const forgetUser = (id: string) => recentUsers.delete(id);

/**
 * The logged-in user. Opening a page asks for several things at once, so for reads the answer is
 * reused for 5 seconds; every change (POST, PUT, PATCH, DELETE) checks role and status right then.
 */
export async function currentUser(): Promise<Profile | null> {
  const id = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!id) return null;
  if (!reading.getStore()) return loadUser(id);
  const now = Date.now();
  const recent = recentUsers.get(id);
  if (recent && now - recent.at < RECENT_MS) return recent.user;
  const user = loadUser(id);
  if (recentUsers.size > 500) recentUsers.clear();
  recentUsers.set(id, { at: now, user });
  // Only approved people are worth remembering; anyone else is checked every time.
  const forget = () => {
    if (recentUsers.get(id)?.user === user) recentUsers.delete(id);
  };
  user.then((u) => u?.status !== "approved" && forget(), forget);
  return user;
}

/**
 * The user, freshly loaded (so role / status changes apply immediately).
 * Accounts linked to codesprintlabs.com are re-checked against the website every few minutes.
 */
async function loadUser(id: string): Promise<Profile | null> {
  const rows = await db().query(
    `select ${USER_COLUMNS}, main_user_id::text as main_user_id, main_checked_at from users where id = $1`,
    [id],
  );
  const row = rows[0] as (Profile & { main_user_id: string | null; main_checked_at: string | null }) | undefined;
  if (!row) return null;
  const profile: Profile & { main_user_id?: string | null; main_checked_at?: string | null } = { ...(await refreshAccess(row)) };
  delete profile.main_user_id;
  delete profile.main_checked_at;
  return { ...profile, linked: !!row.main_user_id };
}

export async function requireUser(): Promise<Profile> {
  const user = await currentUser();
  if (!user) {
    // A valid cookie for a deleted user would otherwise bounce between /login and /hub forever.
    await clearSessionCookie();
    throw new HttpError(401, "Please log in");
  }
  return user;
}

export async function requireApproved(): Promise<Profile> {
  const user = await requireUser();
  if (user.status !== "approved") {
    throw new HttpError(403, user.status === "rejected"
      ? "Your hub access has been turned off by an admin"
      : "Your internship is not approved on codesprintlabs.com");
  }
  return user;
}

export const isStaff = (u: Profile) => u.role === "admin" || u.role === "mentor";

export async function requireStaff(): Promise<Profile> {
  const user = await requireApproved();
  if (!isStaff(user)) throw new HttpError(403, "Mentors and admins only");
  return user;
}

export async function requireAdmin(): Promise<Profile> {
  const user = await requireApproved();
  if (user.role !== "admin") throw new HttpError(403, "Admins only");
  return user;
}

/** Wrap a route handler: turns thrown HttpErrors / DB errors into JSON responses. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<unknown>) {
  return async (...args: A) => {
    try {
      const isRead = args[0] instanceof Request && args[0].method === "GET";
      const result = await (isRead ? reading.run(true, () => fn(...args)) : fn(...args));
      return result instanceof Response ? result : NextResponse.json(result ?? { ok: true });
    } catch (err) {
      unstable_rethrow(err); // let Next.js handle its own control-flow errors (prerender bailout etc.)
      if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
      console.error(err);
      return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
    }
  };
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Invalid JSON body");
  }
}

export function str(v: unknown, field: string, { max = 500, required = false } = {}): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (required && !s) throw new HttpError(400, `${field} is required`);
  if (s.length > max) throw new HttpError(400, `${field} is too long (max ${max})`);
  return s;
}

export function strList(v: unknown, field: string): string[] {
  if (v == null) return [];
  if (!Array.isArray(v)) throw new HttpError(400, `${field} must be a list`);
  const list = v.map((x) => String(x).trim()).filter(Boolean);
  if (list.length > 50 || list.some((x) => x.length > 300)) throw new HttpError(400, `${field} is too long`);
  return list;
}

export function isDate(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function uuid(v: unknown, field = "id"): string {
  if (typeof v !== "string" || !UUID_RE.test(v)) throw new HttpError(400, `Invalid ${field}`);
  return v;
}
