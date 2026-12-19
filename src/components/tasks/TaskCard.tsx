"use client";

import { CalendarDays } from "lucide-react";
import { Avatar, PriorityBadge } from "@/components/ui";
import type { Profile, Task } from "@/lib/types";
import { cn, formatDate, localDate } from "@/lib/utils";

export function TaskCard({
  task: t,
  assignee,
  dragging,
  onOpen,
  onDragStart,
  onDragEnd,
}: {
  task: Task;
  assignee?: Profile;
  dragging?: boolean;
  onOpen: () => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
}) {
  const overdue = t.due_date && t.due_date < localDate() && t.status !== "done" && t.status !== "removed";
  return (
    <button
      type="button"
      draggable={!!onDragStart}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      className={cn(
        "block w-full rounded-2xl border border-line bg-paper p-4 text-left transition hover:border-ink md:cursor-grab md:active:cursor-grabbing",
        dragging && "rotate-1 opacity-50",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className={cn("text-[15px] leading-snug font-medium", t.status === "removed" && "text-muted line-through")}>{t.title}</p>
        <PriorityBadge priority={t.priority} />
      </div>
      {t.description && <p className="mt-1.5 line-clamp-2 text-sm text-muted">{t.description}</p>}
      {(t.due_date || assignee) && (
        <div className="mt-3 flex items-center justify-between text-xs">
          <span className={cn("inline-flex items-center gap-1", overdue ? "font-semibold text-red-600" : "text-muted")}>
            {t.due_date && (<><CalendarDays size={13} /> {formatDate(t.due_date)}</>)}
          </span>
          {assignee && (
            <span className="inline-flex items-center gap-1.5 text-muted">
              <span className="hidden max-w-24 truncate sm:inline">{assignee.full_name.split(" ")[0]}</span>
              <Avatar profile={assignee} size={22} />
            </span>
          )}
        </div>
      )}
    </button>
  );
}
