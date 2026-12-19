"use client";

import { useEffect, useState } from "react";
import { useHub } from "@/components/HubContext";
import { Avatar, Modal, PageHeader, Spinner } from "@/components/ui";
import { api } from "@/lib/client-api";
import type { Priority, Task, TaskStatus } from "@/lib/types";
import { cn, formatDate, localDate } from "@/lib/utils";

const COLUMNS: { status: TaskStatus; title: string; icon: string; tone: string }[] = [
  { status: "todo", title: "To do", icon: "📝", tone: "border-t-zinc-400" },
  { status: "in_progress", title: "In progress", icon: "🔄", tone: "border-t-sky-500" },
  { status: "done", title: "Done", icon: "✅", tone: "border-t-emerald-500" },
  { status: "removed", title: "Removed", icon: "🗑️", tone: "border-t-red-400" },
];

const PRIORITY_STYLE: Record<Priority, string> = {
  high: "bg-red-100 text-red-700",
  medium: "bg-amber-100 text-amber-800",
  low: "bg-zinc-100 text-zinc-600",
};

export default function TasksPage() {
  const { me, isStaff, profileMap } = useHub();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [filter, setFilter] = useState<string>(isStaff ? "all" : "mine");
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);

  useEffect(() => {
    api<{ tasks: Task[] }>("/api/tasks").then((r) => setTasks(r.tasks));
  }, []);

  async function move(id: string, status: TaskStatus) {
    const before = tasks;
    setTasks((prev) => prev?.map((t) => (t.id === id ? { ...t, status } : t)) ?? prev);
    try {
      const { task } = await api<{ task: Task }>(`/api/tasks/${id}`, { method: "PATCH", body: { status } });
      setTasks((prev) => prev?.map((t) => (t.id === id ? task : t)) ?? prev);
    } catch (err) {
      setTasks(before);
      alert((err as Error).message);
    }
  }

  function onSaved(task: Task, deleted = false) {
    setTasks((prev) => {
      const rest = (prev ?? []).filter((t) => t.id !== task.id);
      return deleted ? rest : [task, ...rest];
    });
    setEditing(null);
  }

  if (!tasks) return <Spinner />;

  const visible = tasks.filter((t) =>
    filter === "all" ? true : filter === "mine" ? t.assignee_id === me.id : t.assignee_id === filter,
  );
  const assignees = Array.from(new Set(tasks.map((t) => t.assignee_id).filter(Boolean))) as string[];

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Task board" subtitle="Drag cards between columns to update their status.">
        <select className="input w-auto" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter tasks">
          {isStaff && <option value="all">All tasks</option>}
          <option value="mine">My tasks</option>
          {isStaff &&
            assignees.filter((id) => id !== me.id).map((id) => (
              <option key={id} value={id}>{profileMap.get(id)?.full_name ?? "Unknown"}</option>
            ))}
        </select>
        <button className="btn-primary" onClick={() => setEditing("new")}>+ New task</button>
      </PageHeader>

      <div className="grid min-h-0 flex-1 gap-4 overflow-x-auto p-6 md:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((col) => {
          const items = visible.filter((t) => t.status === col.status);
          return (
            <section
              key={col.status}
              onDragOver={(e) => { e.preventDefault(); setOver(col.status); }}
              onDragLeave={() => setOver((o) => (o === col.status ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const t = tasks.find((x) => x.id === dragId);
                if (t && t.status !== col.status) move(t.id, col.status);
                setDragId(null);
              }}
              className={cn(
                "flex min-h-64 flex-col rounded-xl border border-t-4 border-zinc-200 bg-zinc-50 transition",
                col.tone,
                over === col.status && "bg-brand-50 ring-2 ring-brand-500",
              )}
            >
              <h2 className="flex items-center justify-between px-3 py-2.5 text-sm font-bold text-zinc-700">
                <span>{col.icon} {col.title}</span>
                <span className="rounded-full bg-white px-2 text-xs text-zinc-500">{items.length}</span>
              </h2>
              <div className="flex-1 space-y-2 px-2 pb-3">
                {items.map((t) => {
                  const assignee = t.assignee_id ? profileMap.get(t.assignee_id) : undefined;
                  const overdue = t.due_date && t.due_date < localDate() && t.status !== "done" && t.status !== "removed";
                  return (
                    <div
                      key={t.id}
                      draggable
                      onDragStart={() => setDragId(t.id)}
                      onDragEnd={() => setDragId(null)}
                      onClick={() => setEditing(t)}
                      className={cn(
                        "cursor-grab rounded-lg border border-zinc-200 bg-white p-3 shadow-sm transition hover:border-brand-500 active:cursor-grabbing",
                        dragId === t.id && "opacity-50",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className={cn("text-sm font-medium text-zinc-900", t.status === "removed" && "text-zinc-400 line-through")}>
                          {t.title}
                        </p>
                        <span className={cn("shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase", PRIORITY_STYLE[t.priority])}>
                          {t.priority}
                        </span>
                      </div>
                      {t.description && <p className="mt-1 line-clamp-2 text-xs text-zinc-500">{t.description}</p>}
                      <div className="mt-2 flex items-center justify-between text-xs text-zinc-500">
                        <span className={cn(overdue && "font-semibold text-red-600")}>
                          {t.due_date ? `📅 ${formatDate(t.due_date)}` : ""}
                        </span>
                        {assignee && (
                          <span className="flex items-center gap-1" title={assignee.full_name}>
                            <Avatar profile={assignee} size={20} className="rounded" />
                          </span>
                        )}
                      </div>
                      {/* Keyboard / touch friendly status change */}
                      <select
                        className="mt-2 w-full rounded border border-zinc-200 bg-zinc-50 px-1 py-0.5 text-xs md:hidden"
                        value={t.status}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => move(t.id, e.target.value as TaskStatus)}
                        aria-label="Change status"
                      >
                        {COLUMNS.map((c) => <option key={c.status} value={c.status}>{c.title}</option>)}
                      </select>
                    </div>
                  );
                })}
                {items.length === 0 && <p className="px-2 py-6 text-center text-xs text-zinc-400">Drop tasks here</p>}
              </div>
            </section>
          );
        })}
      </div>

      {editing && (
        <TaskModal task={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={onSaved} />
      )}
    </div>
  );
}

function TaskModal({ task, onClose, onSaved }: { task: Task | null; onClose: () => void; onSaved: (t: Task, deleted?: boolean) => void }) {
  const { me, isStaff, profiles } = useHub();
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [priority, setPriority] = useState<Priority>(task?.priority ?? "medium");
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? "todo");
  const [due, setDue] = useState(task?.due_date ?? "");
  const [assignee, setAssignee] = useState(task?.assignee_id ?? me.id);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canDelete = !task || isStaff || task.created_by === me.id;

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
    if (!task || !confirm("Delete this task permanently? (Tip: move it to Removed to keep a record.)")) return;
    try {
      await api(`/api/tasks/${task.id}`, { method: "DELETE" });
      onSaved(task, true);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Modal open onClose={onClose} title={task ? "Edit task" : "New task"} wide>
      <form onSubmit={save} className="space-y-4">
        <div>
          <label className="label" htmlFor="t-title">Title</label>
          <input id="t-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
        </div>
        <div>
          <label className="label" htmlFor="t-desc">Description</label>
          <textarea id="t-desc" rows={4} className="input" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="t-status">Status</label>
            <select id="t-status" className="input" value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              {COLUMNS.map((c) => <option key={c.status} value={c.status}>{c.icon} {c.title}</option>)}
            </select>
          </div>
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
            <div>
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
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex items-center justify-between">
          {task && canDelete ? (
            <button type="button" className="btn-ghost text-red-600" onClick={remove}>Delete</button>
          ) : <span />}
          <div className="flex gap-2">
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <button className="btn-primary" disabled={busy}>{task ? "Save" : "Create task"}</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
