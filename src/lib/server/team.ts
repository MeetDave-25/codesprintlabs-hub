import "server-only";
import { after } from "next/server";
import { BADGES, KUDOS_EMOJI, KUDOS_MIN_CHARS, KUDOS_PER_DAY as PER_DAY, type PlayerStats, SPRINT_XP, XP } from "../gamify";
import type { Kudos, Profile } from "../types";
import { HttpError, isStaff, str } from "./auth";
import { db } from "./db";
import { notifyKudos, safely } from "./push";
import { HUB_TZ } from "./sprints";

/** Kudos, XP and ranks. Used by the hub's own pages and by codesprintlabs.com (see /api/bridge/team). */

/** The kudos wall (latest 60), or kudos one person received. */
export async function listKudos(user: string | null = null): Promise<Kudos[]> {
  const rows = await db().query(
    `select k.id, k.from_user, k.to_user, k.emoji, k.message, k.created_at from kudos k
     join users f on f.id = k.from_user and f.status = 'approved'
     join users t on t.id = k.to_user and t.status = 'approved'
     where ($1::uuid is null or k.to_user = $1)
     order by k.created_at desc limit 60`,
    [user],
  );
  return rows as Kudos[];
}

/** Give kudos: one a day, never to yourself. */
export async function giveKudos(me: Profile, to: string, input: { emoji?: unknown; message?: unknown }): Promise<Kudos> {
  if (to === me.id) throw new HttpError(400, "Kudos are for your teammates 🙂");
  if (typeof input.emoji !== "string" || !(KUDOS_EMOJI as readonly string[]).includes(input.emoji)) {
    throw new HttpError(400, "Pick an emoji");
  }
  const message = str(input.message, "Message", { required: true, max: 280 });
  if (message.replace(/\s+/g, " ").length < KUDOS_MIN_CHARS) {
    throw new HttpError(400, `Say what they helped you with (at least ${KUDOS_MIN_CHARS} letters)`);
  }
  const [target] = await db()`select id from users where id = ${to} and status = 'approved'`;
  if (!target) throw new HttpError(404, "Teammate not found");
  // One transaction, locked per giver: many requests at once still can't go past the daily limit.
  const sql = db();
  const [, inserted] = await sql.transaction([
    sql`select pg_advisory_xact_lock(hashtext(${`kudos:${me.id}`}))`,
    sql`
      insert into kudos (from_user, to_user, emoji, message)
      select ${me.id}, ${to}, ${input.emoji}, ${message}
      where (select count(*) from kudos where from_user = ${me.id} and created_at >= date_trunc('day', now() at time zone ${HUB_TZ}) at time zone ${HUB_TZ}) < ${PER_DAY}
      returning id, from_user, to_user, emoji, message, created_at`,
  ]);
  const k = inserted[0];
  if (!k) throw new HttpError(429, "You can give one kudos a day. Try again tomorrow.");
  after(safely(() => notifyKudos(me, to, input.emoji as string, message)));
  return k as Kudos;
}

/**
 * Everything that earns XP, one row each: `ev` (user_id, xp, d). $1 is the team's time zone.
 * Amounts and limits are in lib/gamify. Work before XP.from keeps the old amounts (`old_ev`).
 * What closes the easy ways to get free points:
 *  - a task line counts once: short lines, repeats in the same report and lines from earlier reports don't
 *  - how many lines count grows with that day's focus time, so a long made-up list earns nothing extra
 *  - sprints earn XP only on days with a report, up to a daily limit, and only while the hub was open
 *  - a report without real hours earns nothing and doesn't keep a streak going
 *  - giving kudos and the hub's own task board earn nothing
 */
const SPRINT_POINTS = `(minutes / ${SPRINT_XP[0].minutes} * ${SPRINT_XP[0].xp} + case ${SPRINT_XP.slice(1)
  .map((s) => `when minutes % ${SPRINT_XP[0].minutes} >= ${s.minutes} then ${s.xp}`).join(" ")} else 0 end)`;
/** When a task was ticked off. Tasks not touched since before `done_at` existed only have `updated_at`. */
const DONE_AT = `coalesce(done_at, updated_at)`;
const EVENTS = `t as (select (now() at time zone $1)::date as today),
     w as (select date_trunc('week', today)::date as ws, today from t),
     old_ev as (
       select user_id, 10 + 2 * least(coalesce(cardinality(completed), 0), 10) as xp, report_date as d from daily_reports
       union all
       select assignee_id, 15, d from (
         select assignee_id, (at at time zone $1)::date as d,
                row_number() over (partition by assignee_id, (at at time zone $1)::date order by at) as n
         from (select assignee_id, ${DONE_AT} as at from tasks where status = 'done' and assignee_id is not null) x) done where n <= 5
       union all
       select user_id, minutes / 5, (started_at at time zone $1)::date from sprints where minutes is not null
       union all
       select to_user, 10, (created_at at time zone $1)::date from kudos
       union all
       select from_user, 2, (created_at at time zone $1)::date from kudos
     ),
     day_focus as (
       select user_id, (started_at at time zone $1)::date as d, sum(minutes)::int as m, sum(${SPRINT_POINTS})::int as xp
       from sprints where minutes is not null and not app_closed group by 1, 2
     ),
     lines as ( -- each different line once, on the first day it was reported
       select user_id, line, min(report_date) as d from (
         select r.user_id, r.report_date, trim(regexp_replace(lower(c), '[[:space:][:punct:]]+', ' ', 'g')) as line
         from daily_reports r, unnest(r.completed) c) x
       where char_length(line) >= ${XP.taskChars} group by 1, 2
     ),
     line_count as (select user_id, d, count(*) as n from lines group by 1, 2),
     counted as (
       select r.user_id, r.report_date as d, coalesce(f.xp, 0) as sprint_xp,
              exists (select 1 from daily_reports y where y.user_id = r.user_id and y.report_date = r.report_date - 1 and y.hours >= ${XP.minHours}) as on_streak,
              least(coalesce(l.n, 0),
                    ${XP.freeTasks} + coalesce(f.m, 0) / ${XP.taskMinutes})::int as tasks
       from daily_reports r left join day_focus f on f.user_id = r.user_id and f.d = r.report_date
       left join line_count l on l.user_id = r.user_id and l.d = r.report_date
       where r.report_date >= '${XP.from}' and r.hours >= ${XP.minHours}
     ),
     ev as (
       select user_id, xp, d from old_ev where d < '${XP.from}'
       union all
       select user_id, case when on_streak then ${XP.streakReport} else ${XP.report} end
              + ${XP.task} * least(tasks, ${XP.fullDay}) + case when tasks > ${XP.fullDay} then ${XP.bonus} else 0 end
              + least(sprint_xp, ${XP.maxSprints}), d from counted
       union all
       select to_user, ${XP.kudos}, d from (select to_user, (created_at at time zone $1)::date as d from kudos) k where d >= '${XP.from}'
     )`;

/**
 * XP, streaks and badges for everyone, worked out from what they actually did
 * (reports, focus sprints, kudos), so nothing can drift out of sync.
 * Weeks start on Monday in the team's time zone. Includes everyone's hours: only loadGame may use it.
 */
async function calculateGame() {
  const rows = await db().query(
    `with ${EVENTS},
     xp as (
       select user_id, sum(xp)::int as xp,
              coalesce(sum(xp) filter (where d >= w.ws), 0)::int as week_xp,
              coalesce(sum(xp) filter (where d >= w.ws - 7 and d < w.ws), 0)::int as last_week_xp
       from ev, w group by user_id
     ),
     focus as (
       select user_id, sum(m)::int as focus_minutes, max(m)::int as best_focus_day, sum(n)::int as sprints
       from (select user_id, (started_at at time zone $1)::date, sum(minutes) as m, count(*) filter (where ended_at is not null and minutes >= 25) as n
             from sprints where minutes is not null group by 1, 2) x
       group by user_id
     )
     select u.id as user_id, u.role,
            coalesce(xp.xp, 0) as xp, coalesce(xp.week_xp, 0) as week_xp, coalesce(xp.last_week_xp, 0) as last_week_xp,
            (select count(*)::int from daily_reports r where r.user_id = u.id) as reports,
            (select coalesce(sum(r.hours), 0)::float8 from daily_reports r where r.user_id = u.id) as hours,
            (select coalesce(array_agg(report_date::text order by report_date), '{}') from daily_reports r where r.user_id = u.id and r.hours >= ${XP.minHours}) as dates,
            ((select coalesce(sum(c.tasks), 0) from counted c where c.user_id = u.id)
              + (select count(*) from tasks k where k.assignee_id = u.id and k.status = 'done' and (${DONE_AT} at time zone $1)::date < '${XP.from}'))::int as tasks_done,
            coalesce(f.focus_minutes, 0) as focus_minutes, coalesce(f.best_focus_day, 0) as best_focus_day,
            coalesce(f.sprints, 0) as sprints,
            (select count(distinct to_user)::int from kudos k where k.from_user = u.id) as kudos_given,
            (select count(distinct from_user)::int from kudos k where k.to_user = u.id) as kudos_received,
            (select today::text from t) as today, (select ws::text from w) as week_start
     from users u left join xp on xp.user_id = u.id left join focus f on f.user_id = u.id
     where u.status = 'approved'`,
    [HUB_TZ],
  );

  const today = rows[0]?.today as string | undefined;
  const players: (PlayerStats & { role: string })[] = rows.map((r) => {
    const { current, best } = streaks(r.dates as string[], today ?? "");
    const stats = {
      user_id: r.user_id as string,
      role: r.role as string,
      xp: r.xp,
      week_xp: r.week_xp,
      last_week_xp: r.last_week_xp,
      reports: r.reports,
      hours: Math.round(r.hours * 10) / 10,
      tasks_done: r.tasks_done,
      focus_minutes: r.focus_minutes,
      best_focus_day: r.best_focus_day,
      sprints: r.sprints,
      kudos_given: r.kudos_given,
      kudos_received: r.kudos_received,
      streak: current,
      best_streak: best,
      badges: [] as string[],
    };
    stats.badges = BADGES.filter((b) => b.earned(stats)).map((b) => b.id);
    return stats;
  });

  const interns = players.filter((p) => p.role === "intern");
  const top = [...interns].sort((a, b) => b.last_week_xp - a.last_week_xp)[0];
  return {
    players,
    shipper: top && top.last_week_xp > 0 ? { user_id: top.user_id, xp: top.last_week_xp } : null,
    week_start: rows[0]?.week_start ?? null,
  };
}

const GAME_MS = 45_000;
let lastGame: { at: number; game: ReturnType<typeof calculateGame> } | null = null;

/**
 * The leaderboard as `me` may see it. The calculation is the same for everyone, so it's shared for
 * up to 45 s; what differs per person is applied to a copy, every time.
 * `after`: when the newest change this browser heard of happened (ms). An older calculation won't do.
 */
export async function loadGame(me: Profile, after = 0) {
  const now = Date.now();
  // A second of margin: the time comes from another server's clock.
  if (!lastGame || now - lastGame.at > GAME_MS || lastGame.at < after + 1000) {
    const mine = { at: now, game: calculateGame() };
    lastGame = mine;
    mine.game.catch(() => {
      if (lastGame === mine) lastGame = null;
    });
  }
  const game = await lastGame.game;
  // Reported hours are between an intern and their mentors (the badges already used them).
  const staff = isStaff(me);
  return { ...game, players: game.players.map((p) => (staff || p.user_id === me.id ? p : { ...p, hours: 0 })) };
}

/** Days in a row with a report: current (ending today or yesterday) and best ever. */
function streaks(dates: string[], today: string) {
  const days = [...new Set(dates)].map((d) => Date.parse(`${d}T00:00:00Z`) / 86_400_000).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && days[i] - days[i - 1] === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  const t = Date.parse(`${today}T00:00:00Z`) / 86_400_000;
  const last = days[days.length - 1];
  const current = last !== undefined && t - last <= 1 ? run : 0;
  return { current, best };
}
