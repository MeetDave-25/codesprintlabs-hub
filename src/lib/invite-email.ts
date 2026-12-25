import { SITE } from "./site";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const HUB = SITE.hub.replace("https://", "");

/**
 * The onboarding email. `text` is what Gmail can be opened with; `html` is the designed version
 * (inline styles and tables, because email apps need both). Without a name it greets a group.
 */
export function inviteEmail({ name = "", internship = "", whatsapp = "" }: { name?: string; internship?: string; whatsapp?: string }) {
  const first = name.trim().split(/\s+/)[0]?.slice(0, 40) ?? "";
  const hi = first || "there";
  const role = internship ? `Your internship: ${internship}` : "";
  const subject = `Welcome to CodeSprint Labs${first ? `, ${first}` : ""}! Your onboarding steps`;

  const text = `Hi ${hi},

Welcome to CodeSprint Labs! We're happy to have you on the team.${role ? `\n${role}` : ""}

You'll do your internship work with us in the Intern Hub. It's where you send your daily report, see your tasks, chat with the team and get feedback from your mentor. Here is how to get started.

STEP 1: SIGN IN TO THE HUB
${SITE.hub}/login
Use the same email and password as codesprintlabs.com. You don't need a new account.
You can also log in to codesprintlabs.com and click "Team Hub" in the menu.

STEP 2: DO YOUR TASKS
Complete your tasks on codesprintlabs.com and submit them there.

STEP 3: SEND YOUR DAILY REPORT
In the hub, open Daily report every working day. List the tasks you completed, add your hours and press Submit.

GOOD TO KNOW
- Report the same day. You can't fill in a missed day or change a report after you send it.
- Start a focus sprint when you begin working. Sprint time shows as verified hours. If you forget, enter your hours yourself.

NEED HELP?
Reply to this email. If you forgot your password, reset it at ${SITE.login}
${whatsapp ? `
JOIN OUR WHATSAPP GROUP
We share announcements and reminders there:
${whatsapp}
` : ""}
See you in the hub,
The CodeSprint Labs team
`;

  const step = (n: number, title: string, body: string) => `
      <tr>
        <td width="48" valign="top" style="padding:0 0 24px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="34" height="34" align="center" bgcolor="#c6ff2e" style="width:34px;height:34px;background-color:#c6ff2e;border-radius:17px;font-size:16px;font-weight:bold;color:#050505;">${n}</td>
          </tr></table>
        </td>
        <td valign="top" style="padding:0 0 24px;font-size:16px;line-height:25px;">
          <h2 style="margin:0 0 4px;font-size:18px;line-height:32px;">${title}</h2>
          ${body}
        </td>
      </tr>`;
  const button = (href: string, label: string, bg: string, color: string) => `
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px;"><tr>
            <td bgcolor="${bg}" style="background-color:${bg};border-radius:24px;">
              <a href="${esc(href)}" style="display:inline-block;padding:13px 26px;font-size:16px;font-weight:bold;color:${color};text-decoration:none;">${label}</a>
            </td></tr></table>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f2eb;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f4f2eb" style="background-color:#f4f2eb;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;font-family:'Segoe UI',Arial,sans-serif;color:#050505;">

  <tr><td bgcolor="#050505" style="background-color:#050505;border-radius:20px 20px 0 0;padding:28px;">
    <p style="margin:0 0 14px;font-size:14px;font-weight:bold;color:#c6ff2e;">CodeSprint Labs</p>
    <h1 style="margin:0;font-size:28px;line-height:34px;color:#f4f2eb;">Welcome to the team${first ? `, ${esc(first)}` : ""}</h1>${role ? `
    <p style="margin:10px 0 0;font-size:15px;line-height:22px;color:#c9c7be;">${esc(role)}</p>` : ""}
  </td></tr>

  <tr><td bgcolor="#ffffff" style="background-color:#ffffff;border-radius:0 0 20px 20px;padding:28px;font-size:16px;line-height:25px;">
    <p style="margin:0 0 16px;">Hi ${esc(hi)},</p>
    <p style="margin:0 0 28px;">We're happy to have you with us. You'll do your internship work in the <b>Intern Hub</b>. It's where you send your daily report, see your tasks, chat with the team and get feedback from your mentor. Here is how to get started.</p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${step(1, "Sign in to the hub", `<p style="margin:0;">Use the <b>same email and password as codesprintlabs.com</b>. You don't need a new account. You can also log in to codesprintlabs.com and click <b>Team Hub</b> in the menu.</p>${button(`${SITE.hub}/login`, "Open the Intern Hub", "#c6ff2e", "#050505")}
          <p style="margin:8px 0 0;font-size:14px;color:#6b6a63;">${HUB}</p>`)}${step(2, "Do your tasks", `<p style="margin:0;">Complete your tasks on codesprintlabs.com and submit them there.</p>`)}${step(3, "Send your daily report", `<p style="margin:0;">In the hub, open <b>Daily report</b> every working day. List the tasks you completed, add your hours and press Submit.</p>`)}
    </table>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td bgcolor="#f4f2eb" style="background-color:#f4f2eb;border-radius:16px;padding:20px 22px;font-size:16px;line-height:25px;">
        <h2 style="margin:0 0 10px;font-size:18px;line-height:26px;">Good to know</h2>
        <p style="margin:0 0 10px;"><b>Report the same day.</b> You can't fill in a missed day or change a report after you send it.</p>
        <p style="margin:0;"><b>Start a focus sprint when you begin working.</b> Sprint time shows as verified hours. If you forget, enter your hours yourself.</p>
      </td></tr></table>

    <p style="margin:24px 0 0;"><b>Need help?</b> Reply to this email. If you forgot your password, <a href="${SITE.login}" style="color:#050505;font-weight:bold;">reset it on the website</a>.</p>
${whatsapp ? `
    <h2 style="margin:32px 0 4px;font-size:18px;line-height:26px;">Join our WhatsApp group</h2>
    <p style="margin:0;">We share announcements and reminders there.</p>${button(whatsapp, "Join the WhatsApp group", "#050505", "#ffffff")}
` : ""}
    <p style="margin:28px 0 0;">See you in the hub,<br><b>The CodeSprint Labs team</b></p>
  </td></tr>

  <tr><td align="center" style="padding:18px;font-size:13px;line-height:19px;color:#6b6a63;">You're getting this email because you have an internship with CodeSprint Labs.</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
  return { subject, text, html };
}
