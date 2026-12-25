import { body, handle, HttpError, isDate, isStaff, requireApproved, str, uuid } from "@/lib/server/auth";
import { TASK_COLUMNS, TASK_PRIORITIES, TASK_STATUSES } from "@/lib/server/columns";
import { db } from "@/lib/server/db";
import { notifyTask, safely } from "@/lib/server/push";
import { assertNotFlooding } from "@/lib/server/rate-limit";
import { after } from "next/server";

/** Interns: tasks assigned to or created by them. Mentors/admins: all tasks. */
export const GET = handle(async () => {
  const me = await requireApproved();
  const rows = await db().query(
    `select ${TASK_COLUMNS} from tasks
     where $2 or assignee_id = $1 or created_by = $1
     order by case priority when 'high' then 0 when 'medium' then 1 else 2 end, due_date nulls last, created_at desc`,
    [me.id, isStaff(me)],
  );
  return { tasks: rows };
});

export const POST = handle(async (req: Request) => {
  const me = await requireApproved();
  const b = await body(req);
  const title = str(b.title, "Title", { required: true, max: 200 });
  const description = str(b.description, "Description", { max: 4000 });
  const priority = TASK_PRIORITIES.includes(String(b.priority)) ? String(b.priority) : "medium";
  const status = TASK_STATUSES.includes(String(b.status)) ? String(b.status) : "todo";
  const due = isDate(b.due_date) ? b.due_date : null;
  await assertNotFlooding("tasks", "created_by", me.id, 30, 600);
  // Interns can only create tasks for themselves. Mentors/admins may leave a task unassigned (null).
  let assignee: string | null = me.id;
  if (isStaff(me) && b.assignee_id !== undefined) assignee = b.assignee_id ? uuid(b.assignee_id, "assignee") : null;
  if (assignee && assignee !== me.id) {
    const [u] = await db()`select 1 from users where id = ${assignee} and status = 'approved'`;
    if (!u) throw new HttpError(400, "Assignee not found");
  }
  const rows = await db().query(
    `insert into tasks (title, description, priority, status, due_date, assignee_id, created_by)
     values ($1, $2, $3, $4, $5, $6, $7) returning ${TASK_COLUMNS}`,
    [title, description, priority, status, due, assignee, me.id],
  );
  after(safely(() => notifyTask(me, rows[0] as { assignee_id: string | null; title: string })));
  return { task: rows[0] };
});
