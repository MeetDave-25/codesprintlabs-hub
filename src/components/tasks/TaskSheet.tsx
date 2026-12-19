"use client";

import { Trash2 } from "lucide-react";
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
  const [assignee, setAssignee] = useState(task?.assignee_id ?? me.id);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canDelete = !!task && (isStaff || task.created_by === me.id);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const payload: Record<string, unknown> = { title, description, priority, status, due_date: due || null };
    if (isStaff) payload.assignee_id = assignee || null;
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
