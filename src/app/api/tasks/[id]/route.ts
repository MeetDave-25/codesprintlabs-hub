import { body, handle, HttpError, isDate, isStaff, requireApproved, str, uuid } from "@/lib/server/auth";
import { TASK_COLUMNS, TASK_PRIORITIES, TASK_STATUSES } from "@/lib/server/columns";
import { db } from "@/lib/server/db";
import { notifyTask, safely } from "@/lib/server/push";
import { stopSprint } from "@/lib/server/sprints";
import { after } from "next/server";

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/tasks/[id]">) => {
  const me = await requireApproved();
  const id = uuid((await ctx.params).id);
  const [task] = await db()`select assignee_id, created_by from tasks where id = ${id}`;
  const staff = isStaff(me);
  if (!task || (!staff && task.assignee_id !== me.id && task.created_by !== me.id)) {
    throw new HttpError(404, "Task not found");
  }

  const b = await body(req);
  const set: string[] = [];
  const vals: unknown[] = [id];
  const add = (col: string, v: unknown) => {
    vals.push(v);
    set.push(`${col} = $${vals.length}`);
  };
  if (b.title !== undefined) add("title", str(b.title, "Title", { required: true, max: 200 }));
  if (b.description !== undefined) add("description", str(b.description, "Description", { max: 4000 }));
  if (b.status !== undefined) {
    if (!TASK_STATUSES.includes(String(b.status))) throw new HttpError(400, "Invalid status");
    add("status", b.status);
  }
  if (b.priority !== undefined) {
    if (!TASK_PRIORITIES.includes(String(b.priority))) throw new HttpError(400, "Invalid priority");
    add("priority", b.priority);
  }
  if (b.due_date !== undefined) add("due_date", isDate(b.due_date) ? b.due_date : null);
  if (b.assignee_id !== undefined) {
    if (!staff) throw new HttpError(403, "Only mentors and admins can reassign tasks");
    const assignee = b.assignee_id ? uuid(b.assignee_id, "assignee") : null;
    if (assignee) {
      const [u] = await db()`select 1 from users where id = ${assignee} and status = 'approved'`;
      if (!u) throw new HttpError(400, "Assignee not found");
    }
    add("assignee_id", assignee);
  }
  if (!set.length) throw new HttpError(400, "Nothing to update");

  const rows = await db().query(`update tasks set ${set.join(", ")} where id = $1 returning ${TASK_COLUMNS}`, vals);
  // Finished, dropped or back to "to do": the focus timer running for this task stops
  // (the timer of whoever does the task, also when a mentor moves it).
  if (rows[0] && b.status !== undefined && b.status !== "in_progress") await stopSprint(task.assignee_id ?? me.id, id);
  // Reassigned to someone new → tell them.
  if (rows[0] && b.assignee_id && rows[0].assignee_id !== task.assignee_id) {
    after(safely(() => notifyTask(me, rows[0] as { assignee_id: string | null; title: string })));
  }
  return { task: rows[0] };
});

export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/tasks/[id]">) => {
  const me = await requireApproved();
  const id = uuid((await ctx.params).id);
  const rows = await db().query(`delete from tasks where id = $1 and ($3 or created_by = $2) returning id`, [
    id,
    me.id,
    isStaff(me),
  ]);
  if (!rows[0]) throw new HttpError(404, "Task not found (only the creator or a mentor can delete it)");
  return { ok: true };
});
