# CodeSprintLabs Hub

A Slack-style workspace for CodeSprintLabs interns and mentors:

- **Daily reports**: hours worked, tasks completed, in progress, and removed/dropped, plus blockers and notes. One report per day; submitting again updates it. Each new report is posted to `#daily-reports` automatically.
- **Channels and DMs**: team chat that checks for new messages every 3 seconds, with unread dots, edit/delete, and links. Only mentors and admins can post in `#announcements`.
- **Task board**: To do, In progress, Done, and Removed columns, with drag and drop. Mentors assign tasks; interns move their own.
- **Mentor dashboard**: hours per intern, who is missing today's report, blockers, report feedback/comments, and CSV export.
- **Members**: open sign-up, then an admin approves, rejects, or changes each person's role.

Stack: Next.js 16 (App Router) · Neon Postgres · own email/password auth (bcrypt and a signed httpOnly cookie) · Tailwind CSS 4.

## Setup

```bash
npm install
cp .env.local.example .env.local   # then fill in DATABASE_URL and AUTH_SECRET
npm run db:migrate                 # creates tables + default channels (safe to re-run)
npm run dev                        # http://localhost:3000
```

Generate `AUTH_SECRET` with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

**The first account that signs up becomes the admin.** Everyone after that signs up as a *pending intern*, and an admin approves them under **Members**, where they can also be made a mentor.

## Roles

| | Intern | Mentor | Admin |
|---|---|---|---|
| Submit own daily report | ✅ | ✅ | ✅ |
| See other people's reports, comment | own only | ✅ | ✅ |
| Create tasks | for self | for anyone | for anyone |
| Create channels, post announcements | | ✅ | ✅ |
| Approve users, change roles, delete | | | ✅ |

Every API route checks the session and role on the server, so the interface never decides what you're allowed to see.

## Deploying (e.g. Vercel)

1. Push this folder to a GitHub repository.
2. Import it in Vercel and add the `DATABASE_URL` and `AUTH_SECRET` environment variables.
3. Deploy, then point a subdomain such as `hub.codesprintlabs.com` at it, and link to it from the main website.

## Project layout

```
db/schema.sql            database tables, triggers, seed channels
scripts/migrate.mjs      applies the schema (npm run db:migrate)
src/proxy.ts             redirects logged-out users away from /hub
src/lib/auth.ts          session, role checks, input validation
src/app/api/**           REST API (auth, users, channels, messages, sync, reports, tasks)
src/app/hub/**           the workspace UI (home, chat, reports, tasks, dashboard, members)
src/components/**        sidebar shell, shared state, report card, UI bits
```
