"use client";

import { Square, Timer, Trash2 } from "lucide-react";
import { clock, remaining, useSprint } from "@/components/sprint/Sprint";
import { useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { Alert, Sheet, STATUS_META } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { Priority, Task, TaskStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { COLUMNS } from "./constants";

export function TaskSheet({ task, onClose, onSaved }: { task: Task | null; onClose: () => void; onSaved: (t: Task, deleted?: boolean) => void }) {
  const { me, isStaff, profiles } = useHub();
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [priority, setPriority] = useState<Priority>(task?.priority ?? "medium");
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? "todo");
  const [due, setDue] = useState(task?.due_date ?? "");
  const [assignee, setAssignee] = useState(task ? (task.assignee_id ?? "") : me.id);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canDelete = !!task && (isStaff || task.created_by === me.id);
  const sprint = useSprint();
  const focusing = !!task && sprint.mine?.task_id === task.id;
  const canFocus = !!task && !isStaff && task.assignee_id === me.id && (task.status === "todo" || task.status === "in_progress");

  /** Time this task with the focus timer (a "to do" task moves to In progress). */
  async function focus() {
    if (!task) return;
    setError(null);
    try {
      let current = task;
      if (task.status === "todo") {
        current = (await api<{ task: Task }>(`/api/tasks/${task.id}`, { method: "PATCH", body: { status: "in_progress" } })).task;
      }
      await sprint.start(50, task.title.slice(0, 120), task.id);
      onSaved(current);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const payload: Record<string, unknown> = { title, description, priority, status, due_date: due || null };
    if (isStaff) payload.assignee_id = assignee || null;
    if (task) {
      // Send only what was changed here, so saving never undoes someone else's change (or stops a timer).
      const before: Record<string, unknown> = { ...task };
      for (const k of Object.keys(payload)) if (payload[k] === (before[k] ?? null)) delete payload[k];
      if (!Object.keys(payload).length) return onClose();
    }
    try {
      const { task: saved } = task
        ? await api<{ task: Task }>(`/api/tasks/${task.id}`, { method: "PATCH", body: payload })
        : await api<{ task: Task }>("/api/tasks", { body: payload });
      onSaved(saved);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function remove() {
    if (!task || !confirm("Delete this task permanently? Tip: move it to Removed to keep a record.")) return;
    try {
      await api(`/api/tasks/${task.id}`, { method: "DELETE" });
      onSaved(task, true);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Sheet open onClose={onClose} title={task ? "Edit task" : "New task"} wide>
      <form onSubmit={save} className="space-y-5">
        <div>
          <label className="label" htmlFor="t-title">Title</label>
          <input id="t-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus={!task} />
        </div>

        <div>
          <span className="label">Status</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {COLUMNS.map((c) => (
              <button type="button" key={c.status} onClick={() => setStatus(c.status)}
                className={cn("flex min-h-11 items-center justify-center gap-2 rounded-2xl border text-sm font-medium transition",
                  status === c.status ? "border-ink bg-ink text-cream" : "border-line-strong bg-paper hover:bg-cream-2")}>
                <span className={cn("h-2 w-2 rounded-full", STATUS_META[c.status].dot)} /> {c.title}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="label" htmlFor="t-desc">Description</label>
          <textarea id="t-desc" rows={4} className="input" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="t-pri">Priority</label>
            <select id="t-pri" className="input" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="t-due">Due date</label>
            <input id="t-due" type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} />
          </div>
          {isStaff && (
            <div className="sm:col-span-2">
              <label className="label" htmlFor="t-assignee">Assign to</label>
              <select id="t-assignee" className="input" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                <option value="">Unassigned</option>
                {profiles.filter((p) => p.status === "approved").map((p) => (
                  <option key={p.id} value={p.id}>{p.full_name}{p.id === me.id ? " (you)" : ""}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {focusing && sprint.mine ? (
          <div className="flex items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-sm text-cream">
            <span className="h-2 w-2 animate-pulse rounded-full bg-lime" />
            <span className="flex-1">{sprint.mine.paused_at ? "On a break" : "Focusing on this task"} · <b className="tabular-nums text-lime">{clock(remaining(sprint.mine, sprint.now))}</b> left</span>
            <button type="button" className="btn-sm btn rounded-full border border-white/20" onClick={() => sprint.stop().catch(() => {})}>
              <Square size={14} /> Stop
            </button>
          </div>
        ) : canFocus && !sprint.mine ? (
          <button type="button" className="btn-lime w-full" onClick={focus}>
            <Timer size={16} /> Start 50-min focus timer
          </button>
        ) : null}

        {error && <Alert tone="error">{error}</Alert>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
          {canDelete && (
            <button type="button" className="btn-danger" onClick={remove}><Trash2 size={16} /> Delete</button>
          )}
          <span className="hidden flex-1 sm:block" />
          <button className="btn-primary sm:min-w-36" disabled={busy}>{task ? "Save" : "Create task"}</button>
        </div>
      </form>
    </Sheet>
  );
}
