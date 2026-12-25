import "server-only";
import { HUB_TZ } from "./sprints";

const TZ = `'${HUB_TZ.replace(/'/g, "''")}'`;

/** Focus minutes measured by finished sprints on a report's day (that person, team time zone). */
const trackedOn = (t: string) => `(select coalesce(sum(s.minutes), 0)::int from sprints s
  where s.user_id = ${t}.user_id and s.ended_at is not null
    and (s.started_at at time zone ${TZ})::date = ${t}.report_date) as tracked_minutes`;

/** Report columns; `t` is the table name or alias used in the query. */
export const reportColumns = (t = "daily_reports") => `${t}.id, ${t}.user_id, ${t}.report_date::text as report_date,
  ${t}.hours::float8 as hours, ${t}.completed, ${t}.in_progress, ${t}.removed, ${t}.blockers, ${t}.notes,
  ${t}.mood, ${t}.confidence, ${t}.extra_reason, ${t}.created_at, ${t}.updated_at, ${trackedOn(t)}`;

export const TASK_COLUMNS = `tasks.id, tasks.title, tasks.description, tasks.status, tasks.priority, tasks.assignee_id,
  tasks.created_by, tasks.due_date::text as due_date, tasks.created_at, tasks.updated_at,
  (select coalesce(sum(s.minutes), 0)::int from sprints s where s.task_id = tasks.id and s.ended_at is not null) as tracked_minutes`;

export const TASK_STATUSES = ["todo", "in_progress", "done", "removed"];
export const TASK_PRIORITIES = ["low", "medium", "high"];
