import { SITE } from "./site";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The invite to the hub. Styles are inline and the layout is tables, because email apps need both. */
export function inviteEmail(name: string, whatsapp: string) {
  const first = name.trim().split(/\s+/)[0]?.slice(0, 40) || "there";
  const ask = whatsapp ? "Please do these two things today." : "Please sign in today.";
  const subject = whatsapp ? "Join the CodeSprint Labs Intern Hub (2 quick steps)" : "Join the CodeSprint Labs Intern Hub";
  const text = `Hi ${first},

Your internship now has its own workspace, the Intern Hub. It's where you report your work each day, chat with your team and get feedback from your mentor. ${ask}

${whatsapp ? "1. " : ""}Sign in to the Intern Hub
Log in to codesprintlabs.com and click "Team Hub" in the menu.
Or open ${SITE.hub}/login and sign in with the same email and password as codesprintlabs.com.
You don't need a new account, but your internship must be approved.

${whatsapp ? `2. Join the WhatsApp group
${whatsapp}
We share announcements and reminders there.

` : ""}Every working day
- Do your tasks on codesprintlabs.com and submit them there, as usual.
- Then report them in the hub. Open Daily report, list the tasks you completed on the website, add your hours and press Submit.
- Report the same day. You can't fill in a missed day or change a report after you send it, so check it first.

Tip: start the focus timer in the hub when you begin working. It counts your hours for you. If you forget it, just enter your hours yourself.

Can't sign in? Reset your password at ${SITE.login}, or reply to this email and we'll help.

See you in the hub,
The CodeSprint Labs team
`;
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Join the CodeSprint Labs Intern Hub</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f2eb;">
<div style="display:none;max-height:0;overflow:hidden;">${whatsapp ? "Two quick steps: sign in to the Intern Hub and join our WhatsApp group." : "Sign in with your codesprintlabs.com account."}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f4f2eb" style="background-color:#f4f2eb;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;font-family:'Segoe UI',Arial,sans-serif;color:#050505;">

  <tr><td bgcolor="#050505" style="background-color:#050505;border-radius:20px 20px 0 0;padding:28px;">
    <p style="margin:0 0 14px;font-size:14px;font-weight:bold;color:#c6ff2e;">CodeSprint Labs</p>
    <h1 style="margin:0;font-size:28px;line-height:34px;color:#f4f2eb;">Welcome to the Intern Hub</h1>
  </td></tr>

  <tr><td bgcolor="#ffffff" style="background-color:#ffffff;border-radius:0 0 20px 20px;padding:28px;font-size:16px;line-height:25px;">
    <p style="margin:0 0 16px;">Hi ${esc(first)},</p>
    <p style="margin:0 0 28px;">Your internship now has its own workspace, the <b>Intern Hub</b>. It's where you report your work each day, chat with your team and get feedback from your mentor. ${ask}</p>

    <h2 style="margin:0 0 6px;font-size:19px;line-height:26px;">${whatsapp ? "1. " : ""}Sign in to the Intern Hub</h2>
    <p style="margin:0 0 16px;">Log in to codesprintlabs.com and click <b>Team Hub</b> in the menu. Or use the button below and sign in with the <b>same email and password as codesprintlabs.com</b>. You don't need a new account, but your internship must be approved.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
      <td bgcolor="#c6ff2e" style="background-color:#c6ff2e;border-radius:24px;">
        <a href="${SITE.hub}/login" style="display:inline-block;padding:13px 26px;font-size:16px;font-weight:bold;color:#050505;text-decoration:none;">Open the Intern Hub</a>
      </td></tr></table>

${whatsapp ? `
    <h2 style="margin:32px 0 6px;font-size:19px;line-height:26px;">2. Join the WhatsApp group</h2>
    <p style="margin:0 0 16px;">We share announcements and reminders there.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
      <td bgcolor="#050505" style="background-color:#050505;border-radius:24px;">
        <a href="${esc(whatsapp)}" style="display:inline-block;padding:13px 26px;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;">Join the WhatsApp group</a>
      </td></tr></table>

` : ""}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:32px;"><tr>
      <td bgcolor="#f4f2eb" style="background-color:#f4f2eb;border-radius:16px;padding:20px 22px;">
        <h2 style="margin:0 0 10px;font-size:19px;line-height:26px;">Every working day</h2>
        <p style="margin:0 0 10px;"><b>Do your tasks on codesprintlabs.com</b> and submit them there, as usual.</p>
        <p style="margin:0 0 10px;"><b>Then report them in the hub.</b> Open <b>Daily report</b>, list the tasks you completed on the website, add your hours and press Submit.</p>
        <p style="margin:0;"><b>Report the same day.</b> You can't fill in a missed day or change a report after you send it, so check it first.</p>
      </td></tr></table>

    <p style="margin:28px 0 0;">Tip: start the focus timer in the hub when you begin working. It counts your hours for you. If you forget it, just enter your hours yourself.</p>
    <p style="margin:16px 0 0;">Can't sign in? Reset your password on <a href="${SITE.login}" style="color:#050505;font-weight:bold;">codesprintlabs.com</a>, or reply to this email and we'll help.</p>
    <p style="margin:24px 0 0;">See you in the hub,<br><b>The CodeSprint Labs team</b></p>
  </td></tr>

  <tr><td align="center" style="padding:18px;font-size:13px;line-height:19px;color:#6b6a63;">You're getting this email because you have an internship with CodeSprint Labs.</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
  return { subject, text, html };
}
