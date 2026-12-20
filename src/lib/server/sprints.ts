import "server-only";
import { db } from "./db";
import { notifySprintDone, safely } from "./push";

/** Days (for "tracked today" and tracked-vs-reported) are counted in the team's time zone. */
export const HUB_TZ = process.env.HUB_TIMEZONE || "Asia/Kolkata";

export const SPRINT_COLUMNS = `id, user_id, label, planned_minutes, started_at, ended_at, minutes`;

/** Close sprints whose planned time ran out (full time counts) and tell their owners. */
export async function finishDueSprints() {
  const done = await db()`
    update sprints set ended_at = started_at + planned_minutes * interval '1 minute', minutes = planned_minutes
    where ended_at is null and started_at + planned_minutes * interval '1 minute' <= now()
    returning user_id, label, minutes`;
  await Promise.all(done.map((s) => safely(() => notifySprintDone(s.user_id, s.label, s.minutes))()));
  return done.length;
}
