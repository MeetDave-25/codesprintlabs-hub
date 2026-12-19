"use client";

import { Pencil, Trash2 } from "lucide-react";
import { Avatar, RoleBadge } from "@/components/ui";
import type { Message, Profile } from "@/lib/types";
import { cn, formatTime } from "@/lib/utils";
import { RichText } from "./RichText";

export function MessageItem({
  message: m,
  author,
  grouped,
  canEdit,
  canDelete,
  selected,
  onSelect,
  editing,
  onStartEdit,
  onDelete,
  onRetry,
  editor,
}: {
  message: Message;
  author: Profile | null | undefined; // null = report bot
  grouped: boolean;
  canEdit: boolean;
  canDelete: boolean;
  selected: boolean;
  onSelect: () => void;
  editing: boolean;
  onStartEdit: () => void;
  onDelete: () => void;
  onRetry?: () => void;
  editor: React.ReactNode;
}) {
  const bot = m.user_id === null;
  const local = m.pending || m.failed; // not saved on the server yet
  const hasActions = (canEdit || canDelete) && !editing && !local;

  return (
    <div
      onClick={hasActions ? onSelect : undefined}
      className={cn(
        "group relative -mx-2 flex gap-3 rounded-2xl px-2 transition-colors",
        grouped ? "py-0.5" : "mt-3 py-1.5",
        selected ? "bg-cream-2" : "hover:bg-paper/80",
        bot && !grouped && "my-3 border border-line bg-paper py-3",
        m.pending && "opacity-60",
      )}
    >
      <div className="w-9 shrink-0">
        {grouped ? (
          <span className="hidden pt-1 text-[10px] text-faint group-hover:block">{formatTime(m.created_at)}</span>
        ) : (
          <Avatar profile={bot ? null : author} size={36} />
        )}
      </div>

      <div className="min-w-0 flex-1">
        {!grouped && (
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-[15px] font-semibold">{bot ? "Report Bot" : author?.full_name ?? "Unknown"}</span>
            {author && author.role !== "intern" && <RoleBadge role={author.role} />}
            <span className="text-xs text-faint">{formatTime(m.created_at)}</span>
          </div>
        )}
        {editing ? (
          editor
        ) : (
          <p className="text-[15px] leading-relaxed break-words whitespace-pre-wrap">
            <RichText text={m.body} />
            {m.edited_at && <span className="ml-1 text-xs text-faint">(edited)</span>}
          </p>
        )}
        {m.failed && (
          <p className="mt-0.5 text-xs font-medium text-red-700">
            Not sent.{" "}
            <button className="underline" onClick={(e) => { e.stopPropagation(); onRetry?.(); }}>Try again</button>
            {" · "}
            <button className="underline" onClick={(e) => { e.stopPropagation(); onDelete(); }}>Remove</button>
          </p>
        )}
      </div>

      {hasActions && (
        <div
          className={cn(
            "absolute -top-4 right-2 z-10 gap-0.5 rounded-full border border-line bg-paper p-0.5 shadow-sm",
            selected ? "flex" : "hidden group-hover:flex",
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {canEdit && (
            <button className="icon-btn h-8 w-8" title="Edit" aria-label="Edit message" onClick={onStartEdit}>
              <Pencil size={14} />
            </button>
          )}
          {canDelete && (
            <button className="icon-btn h-8 w-8 text-red-600" title="Delete" aria-label="Delete message" onClick={onDelete}>
              <Trash2 size={14} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
