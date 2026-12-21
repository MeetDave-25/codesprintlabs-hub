import { handle, isStaff, requireApproved } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { HUB_TZ } from "@/lib/server/sprints";
import { BADGES, type PlayerStats } from "@/lib/gamify";

/**
 * XP, streaks and badges for everyone, worked out from what they actually did
 * (reports, finished tasks, focus sprints, kudos), so nothing can drift out of sync.
 * Weeks start on Monday in the team's time zone.
 */
export const GET = handle(async () => {
  const me = await requireApproved();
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
            (select coalesce(sum(hours), 0)::float8 from daily_reports r where r.user_id = u.id) as hours,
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
});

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
