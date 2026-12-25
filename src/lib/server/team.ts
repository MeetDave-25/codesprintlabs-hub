import "server-only";
import { after } from "next/server";
import { BADGES, KUDOS_EMOJI, KUDOS_PER_DAY as PER_DAY, type PlayerStats } from "../gamify";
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

/** Give kudos. Up to 5 a day, never to yourself. */
export async function giveKudos(me: Profile, to: string, input: { emoji?: unknown; message?: unknown }): Promise<Kudos> {
  if (to === me.id) throw new HttpError(400, "Kudos are for your teammates 🙂");
  if (typeof input.emoji !== "string" || !(KUDOS_EMOJI as readonly string[]).includes(input.emoji)) {
    throw new HttpError(400, "Pick an emoji");
  }
  const message = str(input.message, "Message", { required: true, max: 280 });
  const [target] = await db()`select id from users where id = ${to} and status = 'approved'`;
  if (!target) throw new HttpError(404, "Teammate not found");
  // One transaction, locked per giver: many requests at once still can't go past the daily limit.
  const sql = db();
  const [, inserted] = await sql.transaction([
    sql`select pg_advisory_xact_lock(hashtext(${`kudos:${me.id}`}))`,
    sql`
      insert into kudos (from_user, to_user, emoji, message)
      select ${me.id}, ${to}, ${input.emoji}, ${message}
      where (select count(*) from kudos where from_user = ${me.id} and created_at > now() - interval '1 day') < ${PER_DAY}
      returning id, from_user, to_user, emoji, message, created_at`,
  ]);
  const k = inserted[0];
  if (!k) throw new HttpError(429, `You can give ${PER_DAY} kudos a day. Try again tomorrow.`);
  after(safely(() => notifyKudos(me, to, input.emoji as string, message)));
  return k as Kudos;
}

/**
 * XP, streaks and badges for everyone, worked out from what they actually did
 * (reports, finished tasks, focus sprints, kudos), so nothing can drift out of sync.
 * Weeks start on Monday in the team's time zone.
 */
export async function loadGame(me: Profile) {
  const staff = isStaff(me);
  const rows = await db().query(
    `with t as (select (now() at time zone $1)::date as today),
     w as (select date_trunc('week', today)::date as ws, today from t),
     ev as (
       select user_id, 10 + 2 * least(coalesce(cardinality(completed), 0), 10) as xp, report_date as d from daily_reports
       union all
       select assignee_id, 15, d from (
         select assignee_id, (updated_at at time zone $1)::date as d,
                row_number() over (partition by assignee_id, (updated_at at time zone $1)::date order by updated_at) as n
         from tasks where status = 'done' and assignee_id is not null) done
       where n <= 5 -- XP for at most 5 finished tasks a day, so nobody farms it with tiny tasks
       union all
       select user_id, minutes / 5, (started_at at time zone $1)::date from sprints where ended_at is not null
       union all
       select to_user, 10, (created_at at time zone $1)::date from kudos
       union all
       select from_user, 2, (created_at at time zone $1)::date from kudos
     ),
     xp as (
       select user_id, sum(xp)::int as xp,
              coalesce(sum(xp) filter (where d >= w.ws), 0)::int as week_xp,
              coalesce(sum(xp) filter (where d >= w.ws - 7 and d < w.ws), 0)::int as last_week_xp
       from ev, w group by user_id
     ),
     focus as (
       select user_id, sum(m)::int as focus_minutes, max(m)::int as best_focus_day, sum(n)::int as sprints
       from (select user_id, (started_at at time zone $1)::date, sum(minutes) as m, count(*) as n
             from sprints where ended_at is not null group by 1, 2) x
       group by user_id
     )
     select u.id as user_id, u.role,
            coalesce(xp.xp, 0) as xp, coalesce(xp.week_xp, 0) as week_xp, coalesce(xp.last_week_xp, 0) as last_week_xp,
            (select count(*)::int from daily_reports r where r.user_id = u.id) as reports,
            -- Verified hours: what each report claimed, capped at what focus sprints measured that day.
            (select coalesce(sum(least(r.hours, coalesce(d.m, 0) / 60.0)), 0)::float8 from daily_reports r
             left join (select (started_at at time zone $1)::date as day, sum(minutes) as m from sprints
                        where user_id = u.id and ended_at is not null group by 1) d on d.day = r.report_date
             where r.user_id = u.id) as hours,
            (select coalesce(array_agg(report_date::text order by report_date), '{}') from daily_reports r where r.user_id = u.id) as dates,
            (select count(*)::int from tasks k where k.assignee_id = u.id and k.status = 'done') as tasks_done,
            coalesce(f.focus_minutes, 0) as focus_minutes, coalesce(f.best_focus_day, 0) as best_focus_day,
            coalesce(f.sprints, 0) as sprints,
            (select count(*)::int from kudos k where k.from_user = u.id) as kudos_given,
            (select count(*)::int from kudos k where k.to_user = u.id) as kudos_received,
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
    // Reported hours are between an intern and their mentors (badges above already used them).
    if (!staff && stats.user_id !== me.id) stats.hours = 0;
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
