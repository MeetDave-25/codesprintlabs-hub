"use client";

import { useParams } from "next/navigation";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useHub } from "@/components/HubContext";
import { Avatar, RoleBadge, Spinner } from "@/components/ui";
import { api } from "@/lib/client-api";
import type { Message } from "@/lib/types";
import { cn, dayLabel, formatTime, localDate } from "@/lib/utils";

const URL_RE = /(https?:\/\/[^\s]+)/g;

function RichText({ text }: { text: string }) {
  return (
    <>
      {text.split(URL_RE).map((part, i) =>
        i % 2 === 1 ? (
          <a key={i} href={part} target="_blank" rel="noreferrer noopener" className="text-brand-600 underline break-all">
            {part}
          </a>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

export default function ChannelPage() {
  const { id } = useParams<{ id: string }>();
  const hub = useHub();
  const { channels, setActiveChannel, onMessage, me, profileMap, channelLabel, dmPartner, isAdmin, isStaff } = hub;
  const channel = channels.find((c) => c.id === id);

  const [messages, setMessages] = useState<Message[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const keepOffset = useRef<number | null>(null);

  // Mark channel active (clears unread) while it's open.
  useEffect(() => {
    setActiveChannel(id);
    return () => setActiveChannel(null);
  }, [id, setActiveChannel]);

  // Initial load.
  useEffect(() => {
    let cancelled = false;
    stickToBottom.current = true;
    api<{ messages: Message[]; hasMore: boolean }>(`/api/channels/${id}/messages`)
      .then((res) => {
        if (cancelled) return;
        setMessages(res.messages);
        setHasMore(res.hasMore);
        setError(null);
      })
      .catch((err) => !cancelled && setError((err as Error).message));
    return () => {
      cancelled = true;
      setMessages(null);
    };
  }, [id]);

  // Live updates from the hub poller.
  useEffect(
    () =>
      onMessage((m) => {
        if (m.channel_id !== id) return;
        setMessages((prev) => {
          if (!prev) return prev;
          if (m.deleted) return prev.filter((x) => x.id !== m.id);
          const i = prev.findIndex((x) => x.id === m.id);
          if (i >= 0) {
            const next = prev.slice();
            next[i] = m;
            return next;
          }
          return [...prev, m].sort((a, b) => a.created_at.localeCompare(b.created_at));
        });
      }),
    [id, onMessage],
  );

  // Scroll handling: stay pinned to the bottom unless the user scrolled up.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (keepOffset.current !== null) {
      el.scrollTop = el.scrollHeight - keepOffset.current;
      keepOffset.current = null;
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  const onScroll = useCallback(() => {
    const el = scroller.current;
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }, []);

  async function loadOlder() {
    if (!messages?.length) return;
    const res = await api<{ messages: Message[]; hasMore: boolean }>(
      `/api/channels/${id}/messages?before=${encodeURIComponent(messages[0].created_at)}`,
    );
    const el = scroller.current;
    keepOffset.current = el ? el.scrollHeight - el.scrollTop : null;
    setMessages((prev) => [...res.messages, ...(prev ?? [])]);
    setHasMore(res.hasMore);
  }

  async function send() {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const { message } = await api<{ message: Message }>(`/api/channels/${id}/messages`, { body: { body: text } });
      setDraft("");
      stickToBottom.current = true;
      setMessages((prev) => (prev && !prev.some((x) => x.id === message.id) ? [...prev, message] : prev));
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    const text = editing.body.trim();
    if (!text) return;
    const { message } = await api<{ message: Message }>(`/api/messages/${editing.id}`, { method: "PATCH", body: { body: text } });
    setMessages((prev) => prev?.map((x) => (x.id === message.id ? message : x)) ?? prev);
    setEditing(null);
  }

  async function remove(m: Message) {
    if (!confirm("Delete this message?")) return;
    await api(`/api/messages/${m.id}`, { method: "DELETE" });
    setMessages((prev) => prev?.filter((x) => x.id !== m.id) ?? prev);
  }

  if (error) return <div className="p-8 text-sm text-red-600">{error}</div>;
  if (!channel || !messages) return <Spinner />;

  const partner = channel.is_dm ? dmPartner(channel) : undefined;
  const readOnly = channel.name === "announcements" && !isStaff;

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b border-zinc-200 px-5 py-3">
        {partner && <Avatar profile={partner} size={32} />}
        <div className="min-w-0">
          <h1 className="truncate font-bold text-zinc-900">{channelLabel(channel)}</h1>
          <p className="truncate text-xs text-zinc-500">
            {channel.is_dm ? partner?.title || partner?.email : channel.description}
          </p>
        </div>
      </header>

      <div ref={scroller} onScroll={onScroll} className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {hasMore && (
          <div className="mb-4 text-center">
            <button className="btn-ghost py-1 text-xs" onClick={loadOlder}>Load older messages</button>
          </div>
        )}
        {messages.length === 0 && (
          <div className="py-16 text-center text-sm text-zinc-500">
            <div className="text-3xl">👋</div>
            This is the very beginning of <b>{channelLabel(channel)}</b>. Say hello!
          </div>
        )}
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const newDay = !prev || localDate(new Date(prev.created_at)) !== localDate(new Date(m.created_at));
          const grouped =
            !newDay && prev && prev.user_id === m.user_id &&
            new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60_000;
          const author = m.user_id ? profileMap.get(m.user_id) : null;
          const mine = m.user_id === me.id;

          return (
            <Fragment key={m.id}>
              {newDay && (
                <div className="my-4 flex items-center gap-3 text-xs font-semibold text-zinc-500">
                  <div className="h-px flex-1 bg-zinc-200" />
                  <span className="rounded-full border border-zinc-200 px-3 py-0.5">{dayLabel(m.created_at)}</span>
                  <div className="h-px flex-1 bg-zinc-200" />
                </div>
              )}
              <div className={cn("group relative -mx-2 flex gap-3 rounded-md px-2 hover:bg-zinc-50", grouped ? "py-0.5" : "mt-2 py-1")}>
                <div className="w-9 shrink-0">
                  {grouped ? (
                    <span className="hidden pt-1 text-[10px] text-zinc-400 group-hover:block">{formatTime(m.created_at)}</span>
                  ) : (
                    <Avatar profile={m.user_id ? author : null} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  {!grouped && (
                    <div className="flex items-baseline gap-2">
                      <span className="text-sm font-bold text-zinc-900">{m.user_id ? author?.full_name ?? "Unknown" : "Report Bot"}</span>
                      {author && author.role !== "intern" && <RoleBadge role={author.role} />}
                      <span className="text-xs text-zinc-400">{formatTime(m.created_at)}</span>
                    </div>
                  )}
                  {editing?.id === m.id ? (
                    <div className="mt-1">
                      <textarea className="input min-h-16" value={editing.body} autoFocus
                        onChange={(e) => setEditing({ id: m.id, body: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); saveEdit(); }
                          if (e.key === "Escape") setEditing(null);
                        }} />
                      <div className="mt-1 flex gap-2 text-xs">
                        <button className="btn-primary px-2 py-1 text-xs" onClick={saveEdit}>Save</button>
                        <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setEditing(null)}>Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-800">
                      <RichText text={m.body} />
                      {m.edited_at && <span className="ml-1 text-xs text-zinc-400">(edited)</span>}
                    </p>
                  )}
                </div>
                {(mine || isAdmin) && editing?.id !== m.id && (
                  <div className="absolute -top-3 right-2 hidden gap-1 rounded-md border border-zinc-200 bg-white p-0.5 shadow-sm group-hover:flex">
                    {mine && (
                      <button className="rounded px-1.5 py-0.5 text-xs hover:bg-zinc-100" title="Edit"
                        onClick={() => setEditing({ id: m.id, body: m.body })}>✏️</button>
                    )}
                    <button className="rounded px-1.5 py-0.5 text-xs hover:bg-zinc-100" title="Delete" onClick={() => remove(m)}>🗑️</button>
                  </div>
                )}
              </div>
            </Fragment>
          );
        })}
      </div>

      <div className="border-t border-zinc-200 px-5 py-3">
        {readOnly ? (
          <p className="rounded-lg bg-zinc-50 px-3 py-2 text-center text-sm text-zinc-500">Only mentors and admins can post here.</p>
        ) : (
          <div className="flex items-end gap-2 rounded-xl border border-zinc-300 bg-white p-2 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
            <textarea
              rows={1}
              className="max-h-40 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none"
              placeholder={`Message ${channelLabel(channel)}`}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <button className="btn-primary px-3 py-1.5" onClick={send} disabled={!draft.trim() || sending} aria-label="Send">
              ➤
            </button>
          </div>
        )}
        <p className="mt-1 text-[11px] text-zinc-400">Enter to send · Shift + Enter for a new line</p>
      </div>
    </div>
  );
}
