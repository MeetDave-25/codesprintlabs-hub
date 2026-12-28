"use client";

import { Plus, Search, Square, Timer, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { COLUMNS } from "@/components/tasks/constants";
import { TaskCard } from "@/components/tasks/TaskCard";
import { TaskSheet } from "@/components/tasks/TaskSheet";
import { clock, remaining, useSprint } from "@/components/sprint/Sprint";
import { PageHeader, Sheet, Spinner, STATUS_META } from "@/components/ui";
import { api, cached, load } from "@/lib/api-client";
import type { Task, TaskStatus } from "@/lib/types";
import { cn, localDate } from "@/lib/utils";

/** Starting a task starts a focus timer this long (its minutes count toward the task). */
const FOCUS_MINUTES = 50;

export default function TasksPage() {
  const { me, isStaff, profileMap, live } = useHub();
  const sprint = useSprint();
  const [tasks, setTasks] = useState<Task[] | null>(() => cached<{ tasks: Task[] }>("/api/tasks")?.tasks ?? null);
  const [filter, setFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [mobileCol, setMobileCol] = useState<TaskStatus>("todo");
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [moving, setMoving] = useState<Task | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);
  const [undo, setUndo] = useState<{ id: string; from: TaskStatus; to: TaskStatus; title: string; note?: string } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    load<{ tasks: Task[] }>("/api/tasks").then((r) => setTasks(r.tasks));
  }, [live.tasks]); // re-fetch whenever anyone changes a task

  useEffect(() => () => clearTimeout(undoTimer.current), []);

  async function move(id: string, status: TaskStatus, opts: { toast?: boolean } = {}) {
    const before = tasks;
    const prev = tasks?.find((t) => t.id === id);
    if (!prev || prev.status === status) return;
    setTasks((list) => list?.map((t) => (t.id === id ? { ...t, status } : t)) ?? list);
    if (opts.toast) {
      clearTimeout(undoTimer.current);
      setUndo({ id, from: prev.status, to: status, title: prev.title });
      undoTimer.current = setTimeout(() => setUndo(null), 4000);
    }
    try {
      const { task } = await api<{ task: Task }>(`/api/tasks/${id}`, { method: "PATCH", body: { status } });
      setTasks((list) => list?.map((t) => (t.id === id ? task : t)) ?? list);
    } catch (err) {
      setTasks(before);
      setUndo(null);
      alert((err as Error).message);
    }
  }

  /** Interns: time a task of their own with the focus timer (optional: shows time per task). */
  const canFocus = (t: Task) => !isStaff && t.assignee_id === me.id && (t.status === "todo" || t.status === "in_progress");
  const focusingOn = (t: Task) => sprint.mine?.task_id === t.id;

  async function startFocus(t: Task) {
    if (!canFocus(t) || focusingOn(t)) return;
    const note = (text: string) => setUndo((u) => (u && u.id === t.id ? { ...u, note: text } : u));
    if (sprint.mine) return note("Your focus timer is already running for something else");
    try {
      await sprint.start(FOCUS_MINUTES, t.title.slice(0, 120), t.id);
      note(`⏱ ${FOCUS_MINUTES}-min focus timer started`);
    } catch (err) {
      note((err as Error).message);
    }
  }

  function moveAndFocus(t: Task, status: TaskStatus) {
    move(t.id, status, { toast: true });
    if (status === "in_progress") startFocus({ ...t, status });
  }

  function onSaved(task: Task, deleted = false) {
    setTasks((prev) => {
      const rest = (prev ?? []).filter((t) => t.id !== task.id);
      return deleted ? rest : [task, ...rest];
    });
    setEditing(null);
  }

  if (!tasks) return <Spinner />;

  const q = query.trim().toLowerCase();
  const visible = tasks.filter(
    (t) =>
      (filter === "all" ? true : filter === "mine" ? t.assignee_id === me.id : t.assignee_id === filter) &&
      (!q || t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)),
  );
  const assignees = Array.from(new Set(tasks.map((t) => t.assignee_id).filter(Boolean))) as string[];
  const count = (s: TaskStatus) => visible.filter((t) => t.status === s).length;
  const today = localDate();
  const overdue = visible.filter((t) => t.due_date && t.due_date < today && t.status !== "done" && t.status !== "removed").length;
  // Interns only see their own tasks, so a filter is noise unless something else is on their board.
  const showFilter = isStaff || assignees.some((id) => id !== me.id);

  const colIndex = COLUMNS.findIndex((c) => c.status === mobileCol);
  const stepCol = (d: number) => {
    const next = COLUMNS[colIndex + d];
    if (next) setMobileCol(next.status);
  };

  const card = (t: Task, desktop: boolean) => (
    <TaskCard
      key={t.id}
      task={t}
      assignee={t.assignee_id && (isStaff || t.assignee_id !== me.id) ? profileMap.get(t.assignee_id) : undefined}
      dragging={dragId === t.id}
      onOpen={() => setEditing(t)}
      onDragStart={desktop ? () => setDragId(t.id) : undefined}
      onDragEnd={desktop ? () => setDragId(null) : undefined}
      onMove={desktop ? undefined : (s) => moveAndFocus(t, s)}
      onMore={desktop ? undefined : () => setMoving(t)}
      focusLeft={focusingOn(t) && sprint.mine ? `${sprint.mine.paused_at ? "on a break, " : ""}${clock(remaining(sprint.mine, sprint.now))}` : null}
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
            {showFilter && (
              <select className="input min-h-11 w-auto min-w-0 flex-1 rounded-full py-2 sm:flex-none" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter tasks">
                <option value="all">{isStaff ? "All tasks" : "Everything I can see"}</option>
                <option value="mine">My tasks</option>
                {isStaff && assignees.filter((id) => id !== me.id).map((id) => (
                  <option key={id} value={id}>{profileMap.get(id)?.full_name ?? "Unknown"}</option>
                ))}
              </select>
            )}
            <button className="btn-primary hidden md:inline-flex" onClick={() => setEditing("new")}><Plus size={18} /> New task</button>
          </>
        }
      />

      <div className="px-4 pb-3 md:px-8">
        <label className="relative block md:max-w-sm">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-faint" />
          <input
            type="search"
            className="input min-h-11 rounded-full pr-10 pl-10"
            placeholder="Search tasks"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search tasks"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute top-1/2 right-2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-muted">
              <X size={16} />
            </button>
          )}
        </label>
        {overdue > 0 && (
          <p className="mt-2 text-xs font-semibold text-red-600">{overdue} overdue task{overdue === 1 ? "" : "s"}</p>
        )}
      </div>

      {/* Mobile: one column at a time, swipe or tap a tab to switch */}
      <div className="pb-28 md:hidden">
        <div className="no-scrollbar sticky top-0 z-10 -mb-1 flex gap-1.5 overflow-x-auto bg-cream px-4 py-2" role="tablist" aria-label="Task status">
          {COLUMNS.map((c) => {
            const active = c.status === mobileCol;
            return (
              <button
                key={c.status}
                role="tab"
                aria-selected={active}
                onClick={(e) => {
                  setMobileCol(c.status);
                  e.currentTarget.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
                }}
                className={cn(
                  "inline-flex min-h-11 flex-1 shrink-0 items-center justify-center gap-1.5 rounded-full border px-3 text-[13px] font-medium whitespace-nowrap transition",
                  active ? "border-ink bg-ink text-cream" : "border-line-strong bg-paper text-ink",
                )}
              >
                {c.title}
                <span className={cn("rounded-full px-1.5 text-xs tabular-nums", active ? "bg-cream/20" : "bg-cream-2 text-muted")}>{count(c.status)}</span>
              </button>
            );
          })}
        </div>
        <div
          className="min-h-[50dvh] space-y-2 px-4 pt-3"
          onTouchStart={(e) => (swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
          onTouchEnd={(e) => {
            const s = swipe.current;
            swipe.current = null;
            if (!s) return;
            const dx = e.changedTouches[0].clientX - s.x;
            const dy = e.changedTouches[0].clientY - s.y;
            if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) stepCol(dx < 0 ? 1 : -1);
          }}
        >
          {visible.filter((t) => t.status === mobileCol).map((t) => card(t, false))}
          {count(mobileCol) === 0 && (
            <div className="rounded-3xl border border-dashed border-line-strong px-6 py-12 text-center text-sm text-muted">
              {q ? "No tasks match your search" : `Nothing in ${COLUMNS[colIndex].title.toLowerCase()}`}
              {!q && mobileCol === "todo" && (
                <button className="btn-outline btn-sm mx-auto mt-4 flex" onClick={() => setEditing("new")}><Plus size={16} /> Add a task</button>
              )}
            </div>
          )}
        </div>
        <button
          onClick={() => setEditing("new")}
          aria-label="New task"
          className="fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 grid h-14 w-14 place-items-center rounded-2xl bg-ink text-lime shadow-xl transition active:scale-95"
        >
          <Plus size={24} />
        </button>
        {undo && (
          <div className="fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 mr-16 flex items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-sm text-cream shadow-xl" role="status">
            <span className="min-w-0 flex-1">
              <span className="block truncate">Moved to {STATUS_META[undo.to].label}</span>
              {undo.note && <span className="block truncate text-xs text-cream/70">{undo.note}</span>}
            </span>
            <button
              className="shrink-0 font-semibold text-lime"
              onClick={() => {
                const u = undo;
                setUndo(null);
                move(u.id, u.from);
              }}
            >
              Undo
            </button>
          </div>
        )}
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

      {moving && (
        <Sheet open onClose={() => setMoving(null)} title="Move task">
          <p className="mb-4 line-clamp-2 text-sm text-muted">{moving.title}</p>
          <div className="grid grid-cols-2 gap-2">
            {COLUMNS.map((c) => (
              <button
                key={c.status}
                disabled={c.status === moving.status}
                onClick={() => {
                  moveAndFocus(moving, c.status);
                  setMoving(null);
                }}
                className={cn(
                  "flex min-h-14 items-center justify-center gap-2 rounded-2xl border text-sm font-medium transition",
                  c.status === moving.status ? "border-ink bg-ink text-cream" : "border-line-strong bg-paper active:bg-cream-2",
                )}
              >
                <span className={cn("h-2 w-2 rounded-full", STATUS_META[c.status].dot)} /> {c.title}
              </button>
            ))}
          </div>
          {focusingOn(moving) ? (
            <button className="btn-outline mt-3 w-full" onClick={() => { sprint.stop().catch(() => {}); setMoving(null); }}>
              <Square size={15} /> Stop focus timer
            </button>
          ) : canFocus(moving) && !sprint.mine ? (
            <button className="btn-lime mt-3 w-full" onClick={() => {
              const t = moving;
              setMoving(null);
              if (t.status === "todo") moveAndFocus(t, "in_progress");
              else sprint.start(FOCUS_MINUTES, t.title.slice(0, 120), t.id).catch((err) => alert((err as Error).message));
            }}>
              <Timer size={15} /> Start {FOCUS_MINUTES}-min focus timer
            </button>
          ) : null}
          <button className="btn-outline mt-3 w-full" onClick={() => { setEditing(moving); setMoving(null); }}>Edit details</button>
        </Sheet>
      )}

      {editing && <TaskSheet task={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={onSaved} />}
    </div>
  );
}
