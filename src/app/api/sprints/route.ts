import { body, handle, HttpError, isDate, isStaff, requireApproved, str, uuid } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { finishDueSprints, HUB_TZ, SPRINT_COLUMNS, sprintSeen } from "@/lib/server/sprints";

/**
 * GET ?date=YYYY-MM-DD
 * Who is sprinting right now, my running sprint, and what I tracked on `date` (default: today).
 */
export const GET = handle(async (req: Request) => {
  const me = await requireApproved();
  await sprintSeen(me.id);
  await finishDueSprints();
  const date = new URL(req.url).searchParams.get("date");
  const day = isDate(date) ? date : null;
  const [live, tracked] = await Promise.all([
    db().query(
      `select ${SPRINT_COLUMNS},
              case when paused_at is not null and (user_id = $1 or $2) then
                (select b.reason from sprint_breaks b where b.user_id = sprints.user_id and b.ended_at is null) end as break_reason
       from sprints where ended_at is null order by started_at`,
      [me.id, isStaff(me)],
    ),
    db().query(
      `select coalesce(sum(minutes), 0)::int as minutes,
              coalesce(array_agg(distinct label) filter (where label <> ''), '{}') as labels,
              count(*) filter (where ended_at is not null)::int as count
       from sprints
       where user_id = $1 and minutes is not null
         and (started_at at time zone $2)::date = coalesce($3::date, (now() at time zone $2)::date)`,
      [me.id, HUB_TZ, day],
    ),
  ]);
  return {
    live,
    mine: live.find((s) => s.user_id === me.id) ?? null,
    tracked: tracked[0],
    now: new Date().toISOString(),
  };
});

/** Start a focus sprint: { minutes: 5–180, label, task_id? } (a task of mine: time per task). */
export const POST = handle(async (req: Request) => {
  const me = await requireApproved();
  const b = await body(req);
  const minutes = Number(b.minutes);
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 180) throw new HttpError(400, "Pick 5 to 180 minutes");
  let label = str(b.label, "What you're working on", { max: 120 });
  const taskId = b.task_id == null || b.task_id === "" ? null : uuid(b.task_id, "task");
  if (taskId) {
    // Only your own tasks (assigned to you) can be timed: the minutes count toward you.
    const [t] = await db()`select title from tasks where id = ${taskId} and assignee_id = ${me.id}`;
    if (!t) throw new HttpError(404, "Task not found");
    if (!label) label = String(t.title).slice(0, 120);
  }
  await finishDueSprints();
  const rows = await db().query(
    `insert into sprints (user_id, label, planned_minutes, task_id) values ($1, $2, $3, $4)
     on conflict (user_id) where ended_at is null do nothing
     returning ${SPRINT_COLUMNS}`,
    [me.id, label, minutes, taskId],
  );
  if (!rows[0]) throw new HttpError(409, "You already have a sprint running");
  return { sprint: rows[0] };
});
