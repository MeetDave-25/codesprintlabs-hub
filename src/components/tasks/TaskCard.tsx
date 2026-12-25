"use client";

import { CalendarDays, Check, MoreHorizontal, Play, RotateCcw, Timer } from "lucide-react";
import { minutesLabel } from "@/components/sprint/Sprint";
import { Avatar, PriorityBadge } from "@/components/ui";
import type { Profile, Task, TaskStatus } from "@/lib/types";
import { cn, formatDate, localDate } from "@/lib/utils";

/** The one-tap "next step" for a card on phones. */
export const NEXT_STEP: Record<TaskStatus, { to: TaskStatus; label: string; icon: typeof Play }> = {
  todo: { to: "in_progress", label: "Start", icon: Play },
  in_progress: { to: "done", label: "Mark done", icon: Check },
  done: { to: "todo", label: "Reopen", icon: RotateCcw },
  removed: { to: "todo", label: "Restore", icon: RotateCcw },
};

export function TaskCard({
  task: t,
  assignee,
  dragging,
  onOpen,
  onDragStart,
  onDragEnd,
  onMove,
  onMore,
  focusLeft,
}: {
  task: Task;
  assignee?: Profile;
  dragging?: boolean;
  onOpen: () => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  /** Phone layout: show a quick-action row under the card. */
  onMove?: (status: TaskStatus) => void;
  onMore?: () => void;
  /** "23:10" while my focus timer runs for this task. */
  focusLeft?: string | null;
}) {
  const overdue = t.due_date && t.due_date < localDate() && t.status !== "done" && t.status !== "removed";
  const next = NEXT_STEP[t.status];
  const NextIcon = next.icon;
  return (
    <div
      draggable={!!onDragStart}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={cn(
        "overflow-hidden rounded-2xl border border-line bg-paper transition hover:border-ink md:cursor-grab md:active:cursor-grabbing",
        dragging && "rotate-1 opacity-50",
      )}
    >
      <button type="button" onClick={onOpen} className="block w-full p-4 text-left">
        <div className="flex items-start justify-between gap-3">
          <p className={cn("min-w-0 text-[15px] leading-snug font-medium break-words", t.status === "removed" && "text-muted line-through")}>{t.title}</p>
          <span className="shrink-0"><PriorityBadge priority={t.priority} /></span>
        </div>
        {t.description && <p className="mt-1.5 line-clamp-2 text-sm break-words text-muted">{t.description}</p>}
        {(focusLeft || (t.tracked_minutes ?? 0) > 0) && (
          <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs">
            {focusLeft && (
              <span className="inline-flex items-center gap-1 rounded-full bg-ink px-2.5 py-1 font-semibold text-lime tabular-nums">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-lime" /> Focusing · {focusLeft} left
              </span>
            )}
            {(t.tracked_minutes ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-cream-2 px-2.5 py-1 font-medium text-muted" title="Focus timer time on this task">
                <Timer size={12} /> {minutesLabel(t.tracked_minutes ?? 0)}
              </span>
            )}
          </div>
        )}
        {(t.due_date || assignee) && (
          <div className="mt-3 flex items-center justify-between gap-2 text-xs">
            <span className={cn("inline-flex items-center gap-1", overdue ? "font-semibold text-red-600" : "text-muted")}>
              {t.due_date && (<><CalendarDays size={13} /> {overdue ? "Overdue · " : ""}{formatDate(t.due_date)}</>)}
            </span>
            {assignee && (
              <span className="inline-flex min-w-0 items-center gap-1.5 text-muted">
                <span className="max-w-28 truncate">{assignee.full_name.split(" ")[0]}</span>
                <Avatar profile={assignee} size={22} />
              </span>
            )}
          </div>
        )}
      </button>
      {onMove && (
        <div className="flex border-t border-line">
          <button
            type="button"
            onClick={() => onMove(next.to)}
            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 text-sm font-semibold transition active:bg-cream-2"
          >
            <NextIcon size={15} /> {next.label}
          </button>
          {onMore && (
            <button
              type="button"
              onClick={onMore}
              aria-label="Move to…"
              className="grid min-h-11 w-14 place-items-center border-l border-line text-muted transition active:bg-cream-2"
            >
              <MoreHorizontal size={18} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
