import "server-only";
import { jwtVerify } from "jose";
import { linkMainAccount } from "./access";
import { HttpError } from "./auth";
import { db } from "./db";
import { checkMainAccess, findMainAccountById } from "./main-site";
import type { Profile } from "../types";

/**
 * One-click sign-in from codesprintlabs.com ("Team Hub" button).
 * The website signs a ticket with HUB_SSO_SECRET (the same value in both projects). It holds
 * only the website user id, lasts 60 seconds and works once.
 */
export function ssoConfigured(): boolean {
  return (process.env.HUB_SSO_SECRET ?? "").length >= 32;
}

/** The website user id in a valid ticket, or null. */
export async function verifyTicket(ticket: string, audience = "codesprintlabs-hub"): Promise<{ mainUserId: string; ticketId: string } | null> {
  try {
    const { payload } = await jwtVerify(ticket, new TextEncoder().encode(process.env.HUB_SSO_SECRET), {
      algorithms: ["HS256"],
      issuer: "codesprintlabs.com",
      audience,
      maxTokenAge: "60s",
      clockTolerance: 10,
    });
    if (!payload.sub || !/^\d{1,18}$/.test(payload.sub) || !payload.jti || payload.jti.length > 64) return null;
    return { mainUserId: payload.sub, ticketId: payload.jti };
  } catch {
    return null;
  }
}

let ensured = false;

/** Marks a ticket as used. False if it was used before. */
export async function consumeTicket(ticketId: string): Promise<boolean> {
  if (!ensured) {
    await db()`create table if not exists sso_tickets (id text primary key, used_at timestamptz not null default now())`;
    ensured = true;
  }
  const rows = await db()`insert into sso_tickets (id) values (${ticketId}) on conflict do nothing returning id`;
  // Tickets die after a minute, so old rows are no longer needed.
  if (Math.random() < 0.05) await db()`delete from sso_tickets where used_at < now() - interval '1 day'`;
  return rows.length === 1;
}

/** The hub account for a website user id. Made on first use; same access rules as signing in. */
export async function hubUserFor(mainUserId: string): Promise<Profile> {
  const account = await findMainAccountById(mainUserId);
  if (!account) throw new HttpError(404, "This codesprintlabs.com account no longer exists.");
  const access = await checkMainAccess(account);
  if (!access.allowed) throw new HttpError(403, access.reason);
  const user = await linkMainAccount(account, access);
  if (user.status !== "approved") throw new HttpError(403, "This hub access has been turned off by an admin.");
  return user;
}

/**
 * For requests made by the website's server on behalf of a logged-in user. The ticket has its own
 * audience, so it can't be used to sign in, and a sign-in ticket can't be used here.
 */
export async function requireWebsiteUser(req: Request): Promise<Profile> {
  if (!ssoConfigured()) throw new HttpError(503, "The website connection isn't set up yet.");
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const verified = token.length < 2000 ? await verifyTicket(token, "codesprintlabs-hub-api") : null;
  if (!verified) throw new HttpError(401, "Not allowed");
  return hubUserFor(verified.mainUserId);
}
