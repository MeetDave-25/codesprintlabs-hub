import "server-only";
import { APP_CLOSED_MINUTES } from "../gamify";
import { db } from "./db";
import { notifySprintDone, safely } from "./push";

/** Days (for "tracked today" and tracked-vs-reported) are counted in the team's time zone. */
export const HUB_TZ = process.env.HUB_TIMEZONE || "Asia/Kolkata";

export const SPRINT_COLUMNS = `id, user_id, label, planned_minutes, started_at, ended_at, minutes, task_id, paused_at, break_seconds, app_closed`;
const RETURNING = SPRINT_COLUMNS.split(", ").map((c) => `sprints.${c}`).join(", ");

/** A break longer than this ends the sprint (the time worked before it still counts). */
export const MAX_BREAK_HOURS = 3;

/** Whole minutes worked so far: breaks (finished ones, and the one going on) don't count. */
const WORKED = `least(planned_minutes, greatest(0,
  floor((extract(epoch from coalesce(paused_at, now()) - started_at) - break_seconds) / 60)))::int`;
/** When a sprint that isn't paused runs out. */
const ENDS_AT = `(started_at + planned_minutes * interval '1 minute' + break_seconds * interval '1 second')`;

/** Seconds since the hub was last seen open, up to `at` (SQL). Under a minute is just the time between heartbeats. */
const GAP = (at: string) => `(case when paused_at is null and ${at} - seen_at > interval '1 minute'
  then round(extract(epoch from ${at} - seen_at))::int else 0 end)`;
/**
 * Adds the gap before `at` to the sprint's closed time (SQL assignments). All gaps count together, so opening
 * the hub for a moment every few minutes doesn't help. Closed too long in total: the sprint earns no XP.
 */
const COUNT_GAP = (at: string) => `closed_seconds = closed_seconds + ${GAP(at)},
  app_closed = (app_closed or closed_seconds + ${GAP(at)} > ${APP_CLOSED_MINUTES * 60})`;

/**
 * This person has the hub open right now (called by the live stream every 25 s). Time it was closed
 * is added to their running sprint. Call it before finishDueSprints: that one judges the last gap.
 */
export async function sprintSeen(userId: string) {
  await db().query(
    `update sprints set ${COUNT_GAP("now()")}, seen_at = now()
     where user_id = $1 and ended_at is null and paused_at is null and ${ENDS_AT} > now()
       and seen_at < now() - interval '15 seconds'`, // several tabs or devices: one write is enough
    [userId],
  );
}

/**
 * Stop this person's running sprint early (optionally only if it's for `taskId`).
 * The minutes focused so far count; under a minute is discarded. A break going on ends with it.
 */
export async function stopSprint(userId: string, taskId: string | null = null) {
  const rows = await db().query(
    `with s as (
       select id, ${WORKED} as m, coalesce(paused_at, now()) as at
       from sprints where user_id = $1 and ended_at is null and ($2::uuid is null or task_id = $2)
     ), ended as (
       update sprints set ended_at = s.at, minutes = s.m, paused_at = null, ${COUNT_GAP("now()")} from s where sprints.id = s.id and s.m >= 1
       returning ${RETURNING}
     ), closed as (
       update sprint_breaks b set ended_at = now() from s where b.user_id = $1 and b.ended_at is null returning b.id
     ), dropped as (
       delete from sprints using s where sprints.id = s.id and s.m < 1 returning sprints.id
     )
     select * from ended`,
    [userId, taskId],
  );
  return rows[0] ?? null;
}

/** Pause my running sprint for a break. The minutes worked so far are saved, so they count at once. */
export async function pauseSprint(userId: string, reason: string) {
  const rows = await db().query(
    `with s as (
       update sprints set minutes = ${WORKED}, paused_at = now(), ${COUNT_GAP("now()")}
       where user_id = $1 and ended_at is null and paused_at is null returning ${RETURNING}
     ), b as (
       insert into sprint_breaks (user_id, sprint_id, reason) select user_id, id, $2 from s
     )
     select * from s`,
    [userId, reason],
  );
  return rows[0] ?? null;
}

/** Continue after a break: the end moves by exactly as long as the break took. */
export async function resumeSprint(userId: string) {
  const rows = await db().query(
    `with s as (
       update sprints set break_seconds = break_seconds + round(extract(epoch from now() - paused_at))::int, paused_at = null, seen_at = now()
       where user_id = $1 and ended_at is null and paused_at is not null returning ${RETURNING}
     ), b as (
       update sprint_breaks set ended_at = now(), came_back = true where user_id = $1 and ended_at is null and exists (select 1 from s)
     )
     select * from s`,
    [userId],
  );
  return rows[0] ?? null;
}

/**
 * Close sprints whose planned time ran out (full time counts) and tell their owners.
 * Sprints left on a break for too long end too, with the time worked before it.
 */
export async function finishDueSprints() {
  const [done] = await Promise.all([
    db().query(
      `update sprints set ended_at = ${ENDS_AT}, minutes = planned_minutes, ${COUNT_GAP(ENDS_AT)}
       where ended_at is null and paused_at is null and ${ENDS_AT} <= now()
       returning user_id, label, minutes, app_closed`,
    ),
    db().query(
      `with s as (
         update sprints set ended_at = paused_at, paused_at = null
         where ended_at is null and paused_at < now() - make_interval(hours => $1) returning id
       )
       update sprint_breaks b set ended_at = now() from s where b.sprint_id = s.id and b.ended_at is null`,
      [MAX_BREAK_HOURS],
    ),
  ]);
  await Promise.all(done.map((s) => safely(() => notifySprintDone(s.user_id, s.label, s.minutes, s.app_closed))()));
  return done.length;
}
