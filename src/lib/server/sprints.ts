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

/** Closes what ran out (`due`), and breaks that lasted too long (`late`). Parts of a "with" query. */
const CLOSE_DUE = `due as (
    update sprints set ended_at = ${ENDS_AT}, minutes = planned_minutes, ${COUNT_GAP(ENDS_AT)}
    where ended_at is null and paused_at is null and ${ENDS_AT} <= now()
    returning user_id, label, minutes, app_closed
  ), late as (
    update sprints set ended_at = paused_at, paused_at = null
    where ended_at is null and paused_at < now() - interval '${MAX_BREAK_HOURS} hours' returning id
  ), late_breaks as (
    update sprint_breaks b set ended_at = now() from late where b.sprint_id = late.id and b.ended_at is null
  )`;

/** These people ($1) have the hub open right now. Time it was closed is added to their running sprint. */
const SEEN = `update sprints set ${COUNT_GAP("now()")}, seen_at = now()
  where user_id = any($1::uuid[]) and ended_at is null and paused_at is null and ${ENDS_AT} > now()
    and seen_at < now() - interval '15 seconds'`; // several tabs or devices: one write is enough

/** For hubs without the live stream (that one uses hubBeat). */
export async function sprintSeen(userId: string) {
  await db().query(SEEN, [[userId]]);
}

/**
 * The live stream's heartbeat, in one query for everyone connected to this server (`ids`): they are here
 * (presence and running sprints), and sprints that ran out are closed. SEEN and CLOSE_DUE never touch the
 * same sprint: one is for those with time left, the other for those without.
 * Returns who is online, which of `ids` may still use the hub, and in how many seconds the next sprint ends.
 */
export async function hubBeat(ids: string[], query: (text: string, params: unknown[]) => Promise<Record<string, unknown>[]>) {
  const [r] = await query(
    `with people as (select id, role from users where id = any($1::uuid[]) and status = 'approved'),
     up as (
       insert into presence (user_id, last_seen) select id, now() from people
       on conflict (user_id) do update set last_seen = now()
     ),
     seen as (${SEEN}),
     ${CLOSE_DUE}
     select (select coalesce(json_agg(json_build_object('id', id, 'role', role)), '[]') from people) as people,
            (select coalesce(json_agg(x.id), '[]') from (
               select id from people union select user_id from presence where last_seen > now() - interval '70 seconds') x) as online,
            (select coalesce(json_agg(due), '[]') from due) as done,
            (select extract(epoch from min(${ENDS_AT}) - now())::float8 from sprints
             where ended_at is null and paused_at is null and ${ENDS_AT} > now()) as next_due`,
    [ids],
  );
  await tellOwners(r.done as Done[]);
  return {
    people: r.people as { id: string; role: string }[],
    online: r.online as string[],
    nextDue: r.next_due as number | null,
  };
}

/** Everyone sprinting (or on a break) right now, with break reasons: use sprintFor before showing it to someone. */
export function runningSprints() {
  return db().query(
    `select ${SPRINT_COLUMNS},
            case when paused_at is null then extract(epoch from ${ENDS_AT} - now())::float8 end as due_in,
            case when paused_at is not null then
              (select b.reason from sprint_breaks b where b.user_id = sprints.user_id and b.ended_at is null) end as break_reason
     from sprints where ended_at is null and (paused_at is not null or ${ENDS_AT} > now()) order by started_at`,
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

/** The reason for a break is for the person themself, mentors and admins. */
export function sprintFor(s: Record<string, unknown>, v: { id: string; staff: boolean }) {
  return v.staff || s.user_id === v.id ? s : { ...s, break_reason: null };
}

type Done = { user_id: string; label: string; minutes: number; app_closed: boolean };
const tellOwners = (done: Done[]) =>
  Promise.all(done.map((s) => safely(() => notifySprintDone(s.user_id, s.label, s.minutes, s.app_closed))()));

/**
 * Close sprints whose planned time ran out (full time counts) and tell their owners.
 * Sprints left on a break for too long end too, with the time worked before it.
 */
export async function finishDueSprints() {
  const done = await db().query(`with ${CLOSE_DUE} select * from due`);
  await tellOwners(done as Done[]);
  return done.length;
}
