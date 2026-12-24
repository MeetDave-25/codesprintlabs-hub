import { linkMainAccount } from "@/lib/server/access";
import { body, handle, HttpError, setSessionCookie } from "@/lib/server/auth";
import { checkMainAccess, findMainAccountById, mainSiteConfigured, type MainAccess, type MainAccount } from "@/lib/server/main-site";
import { consumeTicket, ssoConfigured, verifyTicket } from "@/lib/server/sso";

/** Sign in with a one-time ticket from codesprintlabs.com. Same access rules as the normal login. */
export const POST = handle(async (req: Request) => {
  if (!ssoConfigured() || !mainSiteConfigured()) {
    throw new HttpError(503, "One-click sign-in isn't set up yet. Please sign in with your email and password.");
  }
  const { ticket } = await body(req);
  const verified = typeof ticket === "string" && ticket.length < 2000 ? await verifyTicket(ticket) : null;
  if (!verified || !(await consumeTicket(verified.ticketId))) {
    throw new HttpError(401, "This sign-in link has expired. Open Team Hub from codesprintlabs.com again.");
  }

  let account: MainAccount | null;
  let access: MainAccess | null;
  try {
    account = await findMainAccountById(verified.mainUserId);
    access = account && (await checkMainAccess(account));
  } catch (err) {
    console.error("Main website database unreachable", err);
    throw new HttpError(503, "Couldn't reach codesprintlabs.com. Please try again in a moment.");
  }
  if (!account || !access) throw new HttpError(403, "This codesprintlabs.com account no longer exists.");

  const user = await linkMainAccount(account, access);
  if (user.status === "rejected") throw new HttpError(403, "Your hub access has been turned off by an admin.");
  if (!access.allowed) throw new HttpError(403, access.reason);
  await setSessionCookie(user.id);
  return { ok: true };
});
