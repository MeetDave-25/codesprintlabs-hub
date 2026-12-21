"use client";

import { MessageSquareReply, Pencil, SmilePlus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Avatar, RoleBadge } from "@/components/ui";
import { REACTIONS } from "@/lib/gamify";
import type { Message, Profile } from "@/lib/types";
import { cn, formatTime } from "@/lib/utils";
import { RichText } from "./RichText";

function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86_400)}d ago`;
}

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
  meId,
  profileMap,
  online,
  onReact,
  onOpenThread,
  onLongPress,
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
  meId: string;
  profileMap: Map<string, Profile>;
  online?: boolean;
  onReact: (emoji: string) => void;
  /** Top-level messages only: open (or start) this message's thread. */
  onOpenThread?: () => void;
  /** Phones: long-press opens the actions sheet. */
  onLongPress: () => void;
}) {
  const press = useRef<{ timer?: ReturnType<typeof setTimeout>; x: number; y: number; fired?: boolean }>({ x: 0, y: 0 });
  const coarse = () => window.matchMedia("(pointer: coarse)").matches;
  const cancelPress = () => clearTimeout(press.current.timer);
  const [picking, setPicking] = useState(false);
  const bot = m.user_id === null;
  const local = m.pending || m.failed; // not saved on the server yet
  const hasActions = !editing && !local;
  const reactions = m.reactions ?? [];
  const replies = m.reply_count ?? 0;

  return (
    <div
      onClick={(e) => {
        if (!hasActions || coarse() || (e.target as HTMLElement).closest("a,button,textarea")) return;
        onSelect();
      }}
      onPointerDown={(e) => {
        if (!hasActions || e.pointerType === "mouse" || (e.target as HTMLElement).closest("a,button,textarea")) return;
        press.current = {
          x: e.clientX,
          y: e.clientY,
          timer: setTimeout(() => {
            press.current.fired = true;
            navigator.vibrate?.(10);
            onLongPress();
          }, 450),
        };
      }}
      onPointerMove={(e) => {
        if (Math.abs(e.clientX - press.current.x) + Math.abs(e.clientY - press.current.y) > 10) cancelPress();
      }}
      onPointerUp={cancelPress}
      onTouchEnd={(e) => {
        // Lifting the finger after a long-press must not "tap" the sheet that just opened.
        if (press.current.fired) {
          e.preventDefault();
          press.current.fired = false;
        }
      }}
      onPointerCancel={cancelPress}
      onContextMenu={(e) => {
        if (hasActions && coarse()) {
          e.preventDefault();
          cancelPress();
          onLongPress();
        }
      }}
      onMouseLeave={() => setPicking(false)}
      className={cn(
        "group relative -mx-2 flex gap-3 rounded-2xl px-2 transition-colors pointer-coarse:select-none pointer-coarse:[-webkit-touch-callout:none]",
        grouped ? "py-0.5" : "mt-3 py-1.5",
        selected ? "bg-cream-2" : "pointer-fine:hover:bg-paper/80 active:bg-cream-2/60",
        bot && !grouped && "my-3 border border-line bg-paper py-3",
        m.pending && "opacity-60",
      )}
    >
      <div className="w-9 shrink-0">
        {grouped ? (
          <span className="hidden pt-1 text-[10px] text-faint group-hover:block">{formatTime(m.created_at)}</span>
        ) : (
          <Avatar profile={bot ? null : author} size={36} online={bot ? undefined : online} />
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
            <RichText text={m.body} profileMap={profileMap} meId={meId} />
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

        {reactions.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
            {reactions.map((r) => {
              const mine = r.users.includes(meId);
              const names = r.users.map((u) => (u === meId ? "You" : profileMap.get(u)?.full_name ?? "Someone"));
              return (
                <button
                  key={r.emoji}
                  title={`${names.join(", ")} reacted ${r.emoji}`}
                  aria-label={`${r.emoji} ${r.users.length}${mine ? ", remove your reaction" : ""}`}
                  aria-pressed={mine}
                  onClick={() => onReact(r.emoji)}
                  className={cn(
                    "inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-[13px] font-semibold transition active:scale-95 lg:h-7 lg:px-2",
                    mine ? "border-ink bg-lime" : "border-line bg-paper hover:border-line-strong",
                  )}
                >
                  <span>{r.emoji}</span>
                  <span className="tabular-nums">{r.users.length}</span>
                </button>
              );
            })}
          </div>
        )}

        {onOpenThread && replies > 0 && (
          <button
            onClick={(e) => { e.stopPropagation(); onOpenThread(); }}
            className="group/t mt-1.5 -ml-1 flex items-center gap-2 rounded-xl px-1 py-1 text-left hover:bg-paper"
          >
            <span className="flex -space-x-1.5">
              {(m.reply_users ?? []).slice(0, 3).map((u) => (
                <Avatar key={u} profile={profileMap.get(u)} size={20} className="ring-2 ring-cream" />
              ))}
            </span>
            <span className="text-[13px] font-bold text-ink underline-offset-2 group-hover/t:underline">
              {replies} {replies === 1 ? "reply" : "replies"}
            </span>
            {m.last_reply_at && <span className="text-xs text-faint">Last reply {ago(m.last_reply_at)}</span>}
          </button>
        )}
      </div>

      {hasActions && (
        <div
          className={cn(
            "absolute -top-4 right-2 z-10 items-center gap-0.5 rounded-full border border-line bg-paper p-0.5 shadow-sm",
            selected || picking ? "pointer-fine:flex hidden" : "hidden pointer-fine:group-hover:flex",
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {picking ? (
            <>
              {REACTIONS.map((e) => (
                <button
                  key={e}
                  className="grid h-8 w-8 place-items-center rounded-full text-[17px] transition hover:scale-125 hover:bg-cream-2"
                  aria-label={`React ${e}`}
                  onClick={() => { onReact(e); setPicking(false); }}
                >
                  {e}
                </button>
              ))}
            </>
          ) : (
            <>
              {REACTIONS.slice(0, 3).map((e) => (
                <button
                  key={e}
                  className="hidden h-8 w-8 place-items-center rounded-full text-[15px] hover:bg-cream-2 sm:grid"
                  aria-label={`React ${e}`}
                  onClick={() => onReact(e)}
                >
                  {e}
                </button>
              ))}
              <button className="icon-btn h-8 w-8" title="Add reaction" aria-label="Add reaction" onClick={() => setPicking(true)}>
                <SmilePlus size={15} />
              </button>
              {onOpenThread && (
                <button className="icon-btn h-8 w-8" title="Reply in thread" aria-label="Reply in thread" onClick={onOpenThread}>
                  <MessageSquareReply size={15} />
                </button>
              )}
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
            </>
          )}
        </div>
      )}
    </div>
  );
}
