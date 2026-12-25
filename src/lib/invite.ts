import { inviteEmail } from "./invite-email";
import { isLive, type Person } from "./people";

/** The WhatsApp link is kept in this browser: the code is public, so it can't live there. */
const LINK_KEY = "hub-whatsapp-link";
export const WHATSAPP = "https://chat.whatsapp.com/";
export const INVITE_HINT = "Opens your email app with their onboarding email filled in";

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

const MAX_LINK = 2000; // Windows ignores longer email links
const isPhone = () => /Android|iPhone|iPad/i.test(navigator.userAgent);

/**
 * Open the email app (Gmail on most phones) with address, subject and message filled in.
 * On a computer, a link too long for Windows (many people in Bcc) opens Gmail in the browser instead.
 */
export function openMail(emails: string[], mail: ReturnType<typeof inviteEmail>, field: "to" | "bcc") {
  const list = emails.map((e) => encodeURIComponent(e).replace("%40", "@")).join(",");
  const subject = encodeURIComponent(mail.subject);
  const body = encodeURIComponent(mail.text.replace(/\n/g, "\r\n"));
  const a = document.createElement("a");
  a.href = `mailto:${field === "to" ? `${list}?` : `?bcc=${list}&`}subject=${subject}&body=${body}`;
  if (a.href.length > MAX_LINK && !isPhone()) {
    a.href = `https://mail.google.com/mail/?view=cm&fs=1&${field}=${list}&su=${subject}&body=${encodeURIComponent(mail.text)}`;
    a.target = "_blank";
    a.rel = "noreferrer";
  }
  a.click();
}

/** One-click invite. Calls `setup` instead when the WhatsApp link hasn't been entered in this browser yet. */
export function invitePerson(person: Person, setup: () => void) {
  const link = savedLink();
  if (link.startsWith(WHATSAPP)) openMail([person.email], buildInvite(person, link), "to");
  else setup();
}
