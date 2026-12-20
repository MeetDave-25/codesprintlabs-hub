"use client";

import { Fragment, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { api } from "@/lib/api-client";
import { decodeMentions, encodeMentions } from "@/lib/mentions";
import type { Message } from "@/lib/types";
import { dayLabel, localDate } from "@/lib/utils";
import { MessageItem } from "./MessageItem";

type SetMessages = (fn: (prev: Message[] | null) => Message[] | null) => void;

/** Toggle my reaction locally (the server's live update confirms it a moment later). */
export function toggleReaction(m: Message, emoji: string, meId: string): Message {
  const list = (m.reactions ?? []).map((r) => ({ ...r, users: [...r.users] }));
  const r = list.find((x) => x.emoji === emoji);
  if (!r) list.push({ emoji, users: [meId] });
  else if (r.users.includes(meId)) r.users = r.users.filter((u) => u !== meId);
  else r.users.push(meId);
  return { ...m, reactions: list.filter((x) => x.users.length) };
}

/**
 * A run of messages with grouping, day dividers, edit / delete / react, and
 * (for top-level messages) a way into each one's thread.
 */
export function MessageStream({
  messages,
  setMessages,
  onRetry,
  onOpenThread,
  dayDividers = true,
}: {
  messages: Message[];
  setMessages: SetMessages;
  onRetry: (m: Message) => void;
  onOpenThread?: (m: Message) => void;
  dayDividers?: boolean;
}) {
  const { me, profiles, profileMap, isAdmin, online } = useHub();
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const patch = (id: string, fn: (m: Message) => Message) =>
    setMessages((prev) => prev?.map((x) => (x.id === id ? fn(x) : x)) ?? prev);

  async function saveEdit() {
    if (!editing?.body.trim()) return;
    const { message } = await api<{ message: Message }>(`/api/messages/${editing.id}`, {
      method: "PATCH",
      body: { body: encodeMentions(editing.body.trim(), profiles) },
    });
    patch(message.id, () => message);
    setEditing(null);
    setSelected(null);
  }

  async function remove(m: Message) {
    if (m.failed) {
      setMessages((prev) => prev?.filter((x) => x.id !== m.id) ?? prev);
      return;
    }
    if (!confirm(m.reply_count ? "Delete this message and its thread?" : "Delete this message?")) return;
    await api(`/api/messages/${m.id}`, { method: "DELETE" });
    setMessages((prev) => prev?.filter((x) => x.id !== m.id) ?? prev);
    setSelected(null);
  }

  function react(m: Message, emoji: string) {
    patch(m.id, (x) => toggleReaction(x, emoji, me.id));
    api(`/api/messages/${m.id}/reactions`, { body: { emoji } }).catch(() => patch(m.id, (x) => toggleReaction(x, emoji, me.id)));
  }

  return (
    <>
      {messages.map((m, i) => {
        const prev = messages[i - 1];
        const newDay = dayDividers && (!prev || localDate(new Date(prev.created_at)) !== localDate(new Date(m.created_at)));
        const grouped =
          !newDay && !!prev && prev.user_id === m.user_id && m.user_id !== null && !prev.reply_count &&
          new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60_000;
        const mine = m.user_id === me.id;

        return (
          <Fragment key={m.id}>
            {newDay && (
              <div className="sticky top-0 z-10 my-4 flex justify-center">
                <span className="rounded-full border border-line bg-paper px-3 py-1 text-xs font-semibold shadow-sm">{dayLabel(m.created_at)}</span>
              </div>
            )}
            <MessageItem
              message={m}
              author={m.user_id ? profileMap.get(m.user_id) : null}
              grouped={grouped}
              canEdit={mine}
              canDelete={mine || isAdmin}
              selected={selected === m.id}
              onSelect={() => setSelected((s) => (s === m.id ? null : m.id))}
              editing={editing?.id === m.id}
              onStartEdit={() => setEditing({ id: m.id, body: decodeMentions(m.body, profileMap) })}
              onDelete={() => remove(m)}
              onRetry={() => onRetry(m)}
              meId={me.id}
              profileMap={profileMap}
              online={m.user_id ? online.has(m.user_id) : undefined}
              onReact={(e) => react(m, e)}
              onOpenThread={onOpenThread && !m.parent_id ? () => { setSelected(null); onOpenThread(m); } : undefined}
              editor={
                <div className="mt-1" onClick={(e) => e.stopPropagation()}>
                  <textarea className="input min-h-20" value={editing?.body ?? ""} autoFocus
                    onChange={(e) => setEditing({ id: m.id, body: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); saveEdit(); }
                      if (e.key === "Escape") setEditing(null);
                    }} />
                  <div className="mt-2 flex gap-2">
                    <button className="btn-primary btn-sm" onClick={saveEdit}>Save</button>
                    <button className="btn-outline btn-sm" onClick={() => setEditing(null)}>Cancel</button>
                  </div>
                </div>
              }
            />
          </Fragment>
        );
      })}
    </>
  );
}
