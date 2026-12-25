import { inviteEmail } from "./invite-email";
import { isLive, type Person } from "./people";

/** The WhatsApp link is kept in this browser: the code is public, so it can't live there. */
const LINK_KEY = "hub-whatsapp-link";
export const WHATSAPP = "https://chat.whatsapp.com/";
export const INVITE_HINT = "Opens Gmail with their onboarding email filled in";

export function savedLink() {
  try {
    return localStorage.getItem(LINK_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveLink(link: string) {
  try {
    localStorage.setItem(LINK_KEY, link.trim());
  } catch {
    // private browsing: it just isn't remembered
  }
}

/** The email for one person (their name and internship), or for a group. */
export function buildInvite(person: Person | undefined, link: string) {
  const whatsapp = link.trim().startsWith(WHATSAPP) ? link.trim() : "";
  return inviteEmail({ name: person?.name, internship: person?.enrollments.find(isLive)?.internship, whatsapp });
}

/** Copy with the design kept (and a plain-text version for apps that need it). */
export function copyDesigned({ html, text }: { html: string; text: string }) {
  return navigator.clipboard.write([
    new ClipboardItem({
      "text/html": new Blob([html], { type: "text/html" }),
      "text/plain": new Blob([text], { type: "text/plain" }),
    }),
  ]);
}

/**
 * Open Gmail with the email filled in. Gmail links only carry plain text, so the designed version
 * is copied as well, ready to paste over it. False if the browser blocked the new tab.
 */
export async function openGmail(emails: string[], mail: ReturnType<typeof inviteEmail>, field: "to" | "bcc") {
  await copyDesigned(mail).catch(() => {});
  const q = `${field}=${encodeURIComponent(emails.join(","))}&su=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.text)}`;
  return !!window.open(`https://mail.google.com/mail/?view=cm&fs=1&${q}`, "_blank");
}

/**
 * One-click invite: straight to Gmail. Calls `setup` instead when the WhatsApp link hasn't been
 * entered in this browser yet, or the new tab was blocked.
 */
export async function invitePerson(person: Person, setup: () => void) {
  const link = savedLink();
  if (!link.startsWith(WHATSAPP) || !(await openGmail([person.email], buildInvite(person, link), "to"))) setup();
}
