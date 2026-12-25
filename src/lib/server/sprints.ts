import "server-only";
import { db } from "./db";
import { notifySprintDone, safely } from "./push";

/** Days (for "tracked today" and tracked-vs-reported) are counted in the team's time zone. */
export const HUB_TZ = process.env.HUB_TIMEZONE || "Asia/Kolkata";

export const SPRINT_COLUMNS = `id, user_id, label, planned_minutes, started_at, ended_at, minutes, task_id`;

/**
 * Stop this person's running sprint early (optionally only if it's for `taskId`).
 * The minutes focused so far count; under a minute is discarded.
 */
export async function stopSprint(userId: string, taskId: string | null = null) {
  const rows = await db().query(
    `with s as (
       select id, least(planned_minutes, floor(extract(epoch from now() - started_at) / 60))::int as m
       from sprints where user_id = $1 and ended_at is null and ($2::uuid is null or task_id = $2)
     ), ended as (
       update sprints set ended_at = now(), minutes = s.m from s where sprints.id = s.id and s.m >= 1
       returning ${SPRINT_COLUMNS.split(", ").map((c) => `sprints.${c}`).join(", ")}
     ), dropped as (
       delete from sprints using s where sprints.id = s.id and s.m < 1 returning sprints.id
     )
     select * from ended`,
    [userId, taskId],
  );
  return rows[0] ?? null;
}

/** Close sprints whose planned time ran out (full time counts) and tell their owners. */
export async function finishDueSprints() {
  const done = await db()`
    update sprints set ended_at = started_at + planned_minutes * interval '1 minute', minutes = planned_minutes
    where ended_at is null and started_at + planned_minutes * interval '1 minute' <= now()
    returning user_id, label, minutes`;
  await Promise.all(done.map((s) => safely(() => notifySprintDone(s.user_id, s.label, s.minutes))()));
  return done.length;
}
