import "server-only";

export const REPORT_COLUMNS = `id, user_id, report_date::text as report_date, hours::float8 as hours,
  completed, in_progress, removed, blockers, notes, mood, confidence, created_at, updated_at`;

export const TASK_COLUMNS = `id, title, description, status, priority, assignee_id, created_by,
  due_date::text as due_date, created_at, updated_at`;

export const TASK_STATUSES = ["todo", "in_progress", "done", "removed"];
export const TASK_PRIORITIES = ["low", "medium", "high"];
