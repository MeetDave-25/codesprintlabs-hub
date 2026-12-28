import { INVITE_BATCH, type InviteResult, WHATSAPP_RE } from "@/lib/invite";
import { inviteEmail } from "@/lib/invite-email";
import { body, handle, HttpError, requireStaff } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { isBadAddress, mailConfigured, mailProblem, openMailer } from "@/lib/server/mail";
import { findInvitees, mainSiteConfigured } from "@/lib/server/main-site";
import { assertActionRate } from "@/lib/server/rate-limit";

export const maxDuration = 60;

/** Can the hub send invites itself? Mentors and admins only. */
export const GET = handle(async () => {
  await requireStaff();
  return { ready: mailConfigured() };
});

/**
 * Send the designed onboarding email.
 * { test: true } sends it to me; { ids: [...] } to those codesprintlabs.com accounts. Only ids are
 * accepted: names and addresses come from the website, and anyone without an approved internship is skipped.
 */
export const POST = handle(async (req: Request) => {
  const me = await requireStaff();
  const b = await body(req);
  const whatsapp = typeof b.whatsapp === "string" ? b.whatsapp.trim() : "";
  if (whatsapp && !WHATSAPP_RE.test(whatsapp)) throw new HttpError(400, "That isn't a WhatsApp group link");
  const test = b.test === true;
  const ids = (Array.isArray(b.ids) ? [...new Set(b.ids)] : []) as string[];
  if (!test) {
    if (!ids.length || ids.length > INVITE_BATCH || !ids.every((x) => typeof x === "string" && /^\d{1,18}$/.test(x))) {
      throw new HttpError(400, `Pick 1 to ${INVITE_BATCH} people`);
    }
    if (!mainSiteConfigured()) throw new HttpError(503, "The website database isn't connected");
  }
  if (!mailConfigured()) throw new HttpError(503, "Sending isn't set up yet");
  await assertActionRate("invite", me.id, 60, 3600);

  const mailer = openMailer();
  try {
    if (test) {
      try {
        await mailer.send(me.email, inviteEmail({ name: me.full_name, whatsapp }));
      } catch (err) {
        console.error("Test invite failed", err);
        throw new HttpError(502, mailProblem(err));
      }
      return { sentTo: me.email };
    }

    const [people, blocked] = await Promise.all([
      findInvitees(ids),
      db()`select main_user_id::text as id, lower(email) as email from users where status = 'rejected'`,
    ]);
    const off = new Set(blocked.flatMap((r) => [r.id, r.email]));
    const allowed = new Map(people.filter((p) => !off.has(p.id) && !off.has(p.email.toLowerCase())).map((p) => [p.id, p]));
    const results: InviteResult[] = [];
    for (const id of ids) {
      const p = allowed.get(id);
      if (!p) {
        results.push({ id, status: "not_allowed" });
        continue;
      }
      try {
        await mailer.send(p.email, inviteEmail({ name: p.name, internship: p.internship, whatsapp }));
        results.push({ id, status: "sent" });
      } catch (err) {
        console.error("Invite failed", err);
        results.push({ id, status: "failed" });
        // One bad address: carry on. A login, connection or limit problem would fail for everyone.
        if (!isBadAddress(err)) return { results, error: mailProblem(err) };
      }
    }
    return { results };
  } finally {
    mailer.close();
  }
});
