# CodeSprintLabs Hub

A Slack-style workspace for CodeSprintLabs interns and mentors:

- **Daily reports**: hours worked, tasks completed, in progress, and removed/dropped, plus blockers and notes. One report per day; submitting again updates it. Each new report is posted to `#daily-reports` automatically.
- **Channels and DMs**: real-time team chat. Messages show up instantly, with unread dots, edit/delete, and links. Only mentors and admins can post in `#announcements`.
- **Task board**: To do, In progress, Done, and Removed columns, with drag and drop. Mentors assign tasks; interns move their own.
- **Mentor dashboard**: hours per intern, who is missing today's report, blockers, report feedback/comments, and CSV export.
- **Members**: sign-in uses codesprintlabs.com accounts. Admins see every website enrollment and its hub status, and can block, unblock, or change roles.

Stack: Next.js 16 (App Router) · Neon Postgres · own email/password auth (bcrypt and a signed httpOnly cookie) · Tailwind CSS 4.

## Setup

```bash
npm install
cp .env.local.example .env.local   # then fill in DATABASE_URL, AUTH_SECRET and MAIN_DATABASE_URL
npm run db:migrate                 # creates tables + default channels (safe to re-run)
npm run dev                        # http://localhost:3000
```

Generate `AUTH_SECRET` with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

## Who can sign in

There is no sign-up in the hub. People sign in with the **same email and password they use on codesprintlabs.com**; the hub checks the main website's database (`MAIN_DATABASE_URL`, read-only):

- **Website admins** become hub admins.
- **Students** need an *approved* internship enrollment that hasn't been withdrawn. Their internship title is shown as their hub title.
- Anyone else (pending, rejected, not enrolled, or no account) is refused, with a link to register on the website.

Access is re-checked at most every 10 minutes, so approving or withdrawing someone on the website takes effect in the hub on its own. Hub admins can still **block** someone in the hub (this wins over the website) or make them a mentor under **Members**.

A hub-only admin account (made with `ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/create-admin.mjs`) can always sign in as a fallback.

## Real-time updates

There is no polling. Postgres triggers announce every change with `pg_notify('hub_events', …)` (see `db/schema.sql`), and `/api/live` LISTENs and streams it to each open tab as Server-Sent Events. This works on Vercel, with no extra service:

- New, edited, and deleted messages are pushed as they happen. Your own message shows the moment you press Enter, and turns solid once it's saved.
- Changes to tasks, reports, comments, channels, and members tell the open pages to re-fetch, so nothing needs a manual refresh.
- Each stream lasts about 4.5 minutes (the serverless time limit), then the browser reconnects with `?since=` and catches up on anything it missed. If streaming is blocked, it falls back to polling every 10 seconds.
- LISTEN needs Neon's **direct** (non-pooler) connection. The hub derives it from `DATABASE_URL` by dropping `-pooler`, or uses `DATABASE_URL_UNPOOLED` if that's set. Each open tab holds one connection.
- `vercel.json` pins the functions to `sin1` (Singapore), next to the database, so each query takes milliseconds instead of a round trip across the ocean.

## Roles

| | Intern | Mentor | Admin |
|---|---|---|---|
| Submit own daily report | ✅ | ✅ | ✅ |
| See other people's reports, comment | own only | ✅ | ✅ |
| Create tasks | for self | for anyone | for anyone |
| Create channels, post announcements | | ✅ | ✅ |
| Block/unblock users, change roles, remove | | | ✅ |

Every API route checks the session and role on the server, so the interface never decides what you're allowed to see.

## Deploying (e.g. Vercel)

1. Push this folder to a GitHub repository.
2. Import it in Vercel and add the `DATABASE_URL`, `AUTH_SECRET` and `MAIN_DATABASE_URL` environment variables.
3. Deploy, then point a subdomain such as `hub.codesprintlabs.com` at it, and link to it from the main website.

## Project layout

```
db/schema.sql                 database tables, triggers, seed channels
scripts/migrate.mjs           applies the schema (npm run db:migrate)
scripts/create-admin.mjs      create / reset an admin account
src/proxy.ts                  redirects logged-out users away from /hub
src/app/
  page.tsx                    public landing page
  login/, signup/             auth screens
  hub/                        the workspace (home, reports, chat, c/[id], tasks, dashboard, members)
  api/**                      REST API (auth, users, channels, messages, sync, reports, tasks)
src/components/
  ui/                         design system: Avatar, Sheet, PageHeader, Segmented, badges, states
  brand/                      CodeSprint Labs logo
  hub/                        shell: sidebar (desktop), bottom tab bar (mobile), sheets, shared state
  chat/  reports/  tasks/     feature components
src/lib/
  server/                     server-only: auth + validation, Neon client, SQL column lists
  api-client.ts, nav.ts, types.ts, utils.ts
```

## Design

Matches codesprintlabs.com: cream `#f4f2eb` with a dot grid, ink `#050505`, lime `#c6ff2e`,
Inter + *Instrument Serif* italic accents, pill buttons, and rounded cards. The tokens live in
`src/app/globals.css`. Layouts are mobile-first: phones get a bottom tab bar, bottom-sheet dialogs and a
full-screen chat; from `lg` up the dark sidebar appears.
