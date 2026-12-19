"use client";

import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { COLUMNS } from "@/components/tasks/constants";
import { TaskCard } from "@/components/tasks/TaskCard";
import { TaskSheet } from "@/components/tasks/TaskSheet";
import { PageHeader, Segmented, Spinner, STATUS_META } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { Task, TaskStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function TasksPage() {
  const { me, isStaff, profileMap, live } = useHub();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [filter, setFilter] = useState<string>(isStaff ? "all" : "mine");
  const [mobileCol, setMobileCol] = useState<TaskStatus>("todo");
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);

  useEffect(() => {
    api<{ tasks: Task[] }>("/api/tasks").then((r) => setTasks(r.tasks));
  }, [live.tasks]); // re-fetch whenever anyone changes a task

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

  const visible = tasks.filter((t) => (filter === "all" ? true : filter === "mine" ? t.assignee_id === me.id : t.assignee_id === filter));
  const assignees = Array.from(new Set(tasks.map((t) => t.assignee_id).filter(Boolean))) as string[];
  const count = (s: TaskStatus) => visible.filter((t) => t.status === s).length;

  const card = (t: Task, draggable: boolean) => (
    <TaskCard
      key={t.id}
      task={t}
      assignee={t.assignee_id ? profileMap.get(t.assignee_id) : undefined}
      dragging={dragId === t.id}
      onOpen={() => setEditing(t)}
      onDragStart={draggable ? () => setDragId(t.id) : undefined}
      onDragEnd={draggable ? () => setDragId(null) : undefined}
    />
  );

  return (
    <div className="flex min-h-full flex-col">
      <PageHeader
        eyebrow="Task board"
        title={<>Ship it, <em>one card</em> at a time.</>}
        subtitle={<span className="hidden md:inline">Drag cards between columns to update their status.</span>}
        actions={
          <>
            <select className="input min-h-11 w-auto flex-1 rounded-full py-2 sm:flex-none" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter tasks">
              {isStaff && <option value="all">All tasks</option>}
              <option value="mine">My tasks</option>
              {isStaff && assignees.filter((id) => id !== me.id).map((id) => (
                <option key={id} value={id}>{profileMap.get(id)?.full_name ?? "Unknown"}</option>
              ))}
            </select>
            <button className="btn-primary" onClick={() => setEditing("new")}><Plus size={18} /> New task</button>
          </>
        }
      />

      {/* Mobile: one column at a time */}
      <div className="px-4 pb-6 md:hidden">
        <Segmented
          className="mb-4"
          value={mobileCol}
          onChange={setMobileCol}
          options={COLUMNS.map((c) => ({
            value: c.status,
            label: (
              <span className="inline-flex items-center gap-1.5">
                <span className={cn("h-2 w-2 rounded-full", STATUS_META[c.status].dot)} /> {c.title}
                <span className="opacity-60">{count(c.status)}</span>
              </span>
            ),
          }))}
        />
        <div className="space-y-2">
          {visible.filter((t) => t.status === mobileCol).map((t) => card(t, false))}
          {count(mobileCol) === 0 && (
            <p className="rounded-3xl border border-dashed border-line-strong py-12 text-center text-sm text-muted">No tasks here</p>
          )}
        </div>
      </div>

      {/* Tablet / desktop: kanban board */}
      <div className="hidden flex-1 gap-4 overflow-x-auto px-8 pb-8 md:grid md:grid-cols-2 xl:grid-cols-4">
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
                "flex min-h-72 flex-col rounded-[28px] border border-line bg-cream-2/60 p-2 transition",
                over === col.status && "border-ink bg-lime/30",
              )}
            >
              <h2 className="flex items-center gap-2 px-3 py-2.5 text-sm font-semibold">
                <span className={cn("h-2.5 w-2.5 rounded-full", STATUS_META[col.status].dot)} />
                {col.title}
                <span className="ml-auto rounded-full bg-paper px-2.5 py-0.5 text-xs text-muted">{items.length}</span>
              </h2>
              <div className="flex-1 space-y-2">
                {items.map((t) => card(t, true))}
                {items.length === 0 && <p className="px-3 py-8 text-center text-xs text-faint">Drop tasks here</p>}
              </div>
            </section>
          );
        })}
      </div>

      {editing && <TaskSheet task={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={onSaved} />}
    </div>
  );
}
