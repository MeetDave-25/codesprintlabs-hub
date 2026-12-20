import bcrypt from "bcryptjs";
import { linkMainAccount } from "@/lib/server/access";
import { body, handle, HttpError, setSessionCookie } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { assertLoginAllowed, clearLoginFailures, clientIp, recordLoginFailure } from "@/lib/server/rate-limit";
import { checkMainAccess, findMainAccountByEmail, mainSiteConfigured, verifyMainPassword } from "@/lib/server/main-site";

// Compared against when the email is unknown, so response time doesn't reveal which emails exist.
const DUMMY_HASH = "$2b$10$slHAAGuK1l2TpjtujQSykenrm0JUOV/kZzJfLgXhmYZTbi2tYE39G";

const REGISTER_URL = "https://www.codesprintlabs.com/auth/register";

/**
 * Sign in with a codesprintlabs.com account (same email + password as the website).
 * Only website admins and students with an APPROVED internship get in.
 *
 * Fallback: hub-only admin accounts (made with scripts/create-admin.mjs) can still sign
 * in with their hub password, so you're never locked out if the website DB is down.
 */
export const POST = handle(async (req: Request) => {
  const b = await body(req);
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  const password = typeof b.password === "string" ? b.password : "";
  if (!email || !password) throw new HttpError(400, "Enter your email and password");
  if (email.length > 254 || password.length > 200) throw new HttpError(400, "Wrong email or password");

  // Stop password guessing: too many recent failures for this email or IP → wait.
  const ip = clientIp(req);
  await assertLoginAllowed(email, ip);

  // 1) The main website decides who gets in.
  if (mainSiteConfigured()) {
    let account = null;
    try {
      account = await findMainAccountByEmail(email);
    } catch (err) {
      console.error("Main website database unreachable", err);
    }
    if (account && (await verifyMainPassword(account, password))) {
      await clearLoginFailures(email);
      const access = await checkMainAccess(account);
      const user = await linkMainAccount(account, access);
      if (user.status === "rejected") throw new HttpError(403, "Your hub access has been turned off by an admin.");
      if (!access.allowed) throw new HttpError(403, access.reason);
      await setSessionCookie(user.id);
      return { ok: true };
    }
  }

  // 2) Hub-only admin fallback.
  const rows = await db()`select id, password_hash, role, status from users where lower(email) = ${email}`;
  const local = rows[0] as { id: string; password_hash: string; role: string; status: string } | undefined;
  const hash = local?.password_hash?.startsWith("$2") ? local.password_hash : DUMMY_HASH;
  const ok = await bcrypt.compare(password, hash);
  if (local && ok && local.role === "admin" && local.status === "approved") {
    await clearLoginFailures(email);
    await setSessionCookie(local.id);
    return { ok: true };
  }

  await recordLoginFailure(email, ip);
  throw new HttpError(
    401,
    mainSiteConfigured()
      ? `Wrong email or password. Use your codesprintlabs.com account — no account yet? Register at ${REGISTER_URL}`
      : "Wrong email or password",
  );
});
