# CodeSprintLabs Hub

A Slack-style workspace for CodeSprintLabs interns and mentors:

- **Daily reports**: hours worked, tasks completed, in progress, and removed/dropped, plus blockers and notes. One report per day; submitting again updates it. Each new report is posted to `#daily-reports` automatically.
- **Channels and DMs**: real-time team chat. Messages show up instantly, with unread dots, edit/delete, links, emoji reactions, threaded replies, `@mentions`, and green "online" dots. Only mentors and admins can start posts in `#announcements`; everyone can react and reply in threads.
- **Sprint Mode**: a focus timer (25, 50 or 90 minutes, with a label). The team sees who is "Sprinting now", tracked time can fill in the report's hours, and mentors compare tracked with reported hours.
- **Team Pulse**: an optional mood (😫 to 🤩) and confidence (1–5) with each daily report. Mentors get a 7-day heatmap and a heads-up when someone has 3 rough days in a row.
- **Kudos**: thank a teammate with an emoji and a short message (one a day, at least 20 letters about their work; mentors and admins can remove one). They get a notification, and kudos show on the Team page.
- **XP, levels and badges**: XP from daily reports, focus sprints and kudos, plus streaks, 9 badges, a weekly leaderboard (interns) and "Shipper of the week". The Team page also ranks interns by task points from codesprintlabs.com (`/api/points`).
- **Task board**: To do, In progress, Done, and Removed columns, with drag and drop. Mentors assign tasks; interns move their own.
- **Mentor dashboard**: hours per intern (reported and tracked), who is missing today's report, Team Pulse, blockers, report feedback/comments, and CSV export.
- **Members**: sign-in uses codesprintlabs.com accounts. Admins see every website enrollment and its hub status, and can block, unblock, or change roles.

Stack: Next.js 16 (App Router) · Neon Postgres · own email/password auth (bcrypt and a signed httpOnly cookie) · Tailwind CSS 4.

## Setup

```bash
npm install
cp .env.local.example .env.local   # then fill in the values (see the comments in the file)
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
- Changes to tasks, reports, comments, channels, and members tell the open pages to re-fetch, so nothing needs a manual refresh. Interns only hear about their own reports and tasks. Everyone else's work reaches them as "xp" (the leaderboard), spread over a minute so 40 hubs don't ask at once.
- Who is sprinting is sent inside the update itself, so "Sprinting now" needs no request.
- Each stream lasts about 4.5 minutes (the serverless time limit). The browser opens the next one before it ends, so nothing is missed and nothing is loaded again. After a real interruption it reconnects with `?since=` and catches up. If streaming is blocked, it falls back to polling every 10 seconds.
- LISTEN needs Neon's **direct** (non-pooler) connection. The hub derives it from `DATABASE_URL` by dropping `-pooler`, or uses `DATABASE_URL_UNPOOLED` if that's set. Everyone on the same server shares one connection, one heartbeat query every 25 s, and one read per change (`src/lib/server/live.ts`, which also decides who may see what).
- **Keep it cheap** (every request and heartbeat counts toward the hosting limits): a GET never writes anything that announces a change, `seen_at` updates are never announced (that once made every hub re-fetch in a loop), and screens use `load()` from `src/lib/api-client.ts`, which reuses what's already current.
- `vercel.json` pins the functions to `sin1` (Singapore), next to the database, so each query takes milliseconds instead of a round trip across the ocean.

## Notifications

Slack-style, in two layers:

- **While the hub is open:** a pop-up (with a soft chime) for new DMs, channel messages, and daily reports, plus an unread count in the browser tab. These come from the live stream.
- **When the hub is closed or in the background:** Web Push notifications on phones and computers. They're sent from the API routes (`src/lib/server/push.ts`, run with `after()` so sending never slows a request) for DMs, @mentions and thread replies, channel messages, new daily reports (to mentors/admins), report comments, tasks assigned to you, kudos, and finished focus sprints. Tapping one opens the right page. `public/sw.js` shows them, and skips them when the hub is already open and focused.

Everyone turns notifications on from the 🔔 bell (or the card on Home) and picks which kinds they want. On **iPhone**, push only works after *Share → Add to Home Screen* (iOS 16.4+); `app/manifest.ts` makes the hub installable.

Push needs a VAPID key pair in `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (make one with `npx web-push generate-vapid-keys`). Without them, the in-hub pop-ups still work and push is switched off.

## Chat, Sprint Mode, Pulse, Kudos and XP

- **Threads and reactions:** a reply has `messages.parent_id` (one level deep). A database trigger touches the thread's first message when a reply or reaction changes, so its reply count and reactions update live for everyone. Reactions come from a fixed emoji list (`src/lib/gamify.ts`).
- **Mentions** are stored as `<@user-id>` in the message text, so they survive renames. The composer turns `@Full Name` into that on send. Mentioned people, and people already in a thread, get a "Replies & mentions" notification.
- **Presence:** each open hub refreshes `presence.last_seen` through the live stream's heartbeat (every 25 s). Anyone seen in the last 70 s counts as online.
- **Sprints:** one running sprint per person. A sprint that runs out is finished by the live stream, at full length and on time, and its owner gets a notification. Stopping early keeps the minutes so far. Under 1 minute is discarded. Days are counted in `HUB_TIMEZONE` (default `Asia/Kolkata`).
- **XP** (`/api/gamification`) is calculated from what people actually did, so it can't drift: from 27 Dec 2026 (earlier work keeps its old XP): report 5, or 10 on a streak, + 3 per new task for the first 7 and +10 once for more than 7 (2 tasks count, plus 1 per 30 focused minutes); sprints of 25/50/90 minutes 10/20/30 on days with a report (60 a day at most, none if the hub was closed over 5 minutes in total); kudos received 5. A report under half an hour earns nothing, and one can't claim more hours than the day has had. Giving kudos and the hub's own task board earn nothing. Amounts are in `XP` in `src/lib/gamify.ts`; the query is `EVENTS` in `src/lib/server/team.ts`, and the result is shared by everyone for up to 45 s (never older than the latest change). Weeks start on Monday. Levels and badges are listed in `src/lib/gamify.ts`.

## Installable app (PWA)

The hub installs like a native app on Android, iPhone, Windows, and Mac:

- **Install:** an *Install the app* button (Home card, phone menu, desktop sidebar) on Chrome/Edge/Android. On iPhone it shows the *Share → Add to Home Screen* steps.
- **Offline:** `public/sw.js` serves `public/offline.html` when there's no connection, and caches the hashed build files so repeat loads are instant. API calls and the live stream are never cached. Inside the hub, an "offline" bar shows while the connection is down.
- **Icon badge:** unread count on the installed app's icon. Long-press the icon for shortcuts to Report, Chat, and Tasks (`app/manifest.ts`).
- `next.config.ts` sends security headers and serves `sw.js` uncached, so updates reach everyone. When `sw.js` changes, bump `CACHE` in it.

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
2. Import it in Vercel and add the `DATABASE_URL`, `AUTH_SECRET`, `MAIN_DATABASE_URL`, `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` environment variables.
3. To send designed invite emails from the hub, also add `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` and `SMTP_PASS`, plus `SMTP_FROM` for services like Resend (see `.env.local.example`).
4. Deploy, then point a subdomain such as `hub.codesprintlabs.com` at it, and link to it from the main website.

### On Railway (one server that is always on)

No config file is needed: Railway installs, builds and starts it from the scripts in `package.json`, and passes `PORT`. Node 22 is required (`engines` in `package.json`), because the live stream uses its built-in WebSocket.

1. New project from this GitHub repository, with the same environment variables as above plus `HUB_SSO_SECRET` (the same value as on the main website).
2. Settings: region Singapore (next to the database), healthcheck path `/api/health`, one replica, serverless off (a sleeping server would miss sprints ending).
3. Test on the `*.up.railway.app` address, then add `hub.codesprintlabs.com` as a custom domain and copy both DNS records.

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
