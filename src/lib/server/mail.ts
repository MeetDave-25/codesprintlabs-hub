import "server-only";
import nodemailer from "nodemailer";

/** The address emails come from. Services like Resend sign in with a plain username, so they need SMTP_FROM. */
const fromAddress = () => (process.env.SMTP_FROM || process.env.SMTP_USER || "").trim();

/** Sending needs SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS (Gmail app password, Hostinger, Resend…). */
export const mailConfigured = () =>
  !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && /^[^\s@<>]+@[^\s@<>]+$/.test(fromAddress()));

/** One connection for a batch of emails. Call close() when done. */
export function openMailer() {
  const port = Number(process.env.SMTP_PORT) || 465;
  const host = process.env.SMTP_HOST;
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    // Never send the mailbox password over an unencrypted connection (except to a test server on this machine).
    requireTLS: port !== 465 && host !== "localhost",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    pool: true,
    maxConnections: 1,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  const from = { name: "CodeSprint Labs", address: fromAddress() };
  return {
    send: (to: string, mail: { subject: string; text: string; html: string }) =>
      transport.sendMail({ from, to: { name: "", address: to }, ...mail }),
    close: () => transport.close(),
  };
}

/** The service won't send from our address yet (Resend: domain not verified). Fails for everyone. */
const senderRefused = (err: unknown) =>
  /not verified|verify a domain|testing emails/i.test((err as { response?: string }).response ?? "");

/** The mail server refused this one address for good (not a sending limit): others can still be sent. */
export function isBadAddress(err: unknown) {
  const e = err as { code?: string; responseCode?: number; response?: string };
  return !senderRefused(err) && e.code === "EENVELOPE" && (e.responseCode ?? 0) >= 500 && !/limit|quota|rate/i.test(e.response ?? "");
}

export function mailProblem(err: unknown) {
  const code = (err as { code?: string }).code;
  if (code === "EAUTH") return "The mailbox refused the sign-in. Check SMTP_USER and SMTP_PASS in Vercel.";
  if (senderRefused(err)) return "The email service hasn't verified your domain yet. Verify it there, and check SMTP_FROM in Vercel uses that domain.";
  if (code === "EENVELOPE" || code === "EMESSAGE") return "The mail server refused the email. The mailbox may have reached its sending limit: try again later.";
  return "Couldn't reach the mail server. Check SMTP_HOST and SMTP_PORT in Vercel, then try again.";
}
