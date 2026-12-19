"use client";

import { ArrowLeft, Hash, Megaphone } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Composer } from "@/components/chat/Composer";
import { MessageItem } from "@/components/chat/MessageItem";
import { useHub } from "@/components/hub/HubContext";
import { Avatar, Spinner } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { Message } from "@/lib/types";
import { dayLabel, localDate } from "@/lib/utils";

let tempSeq = 0; // ids for not-yet-saved messages

const byCreated = (a: Message, b: Message) => a.created_at.localeCompare(b.created_at);

/** Drop the first still-sending placeholder with this text (its saved copy just arrived). */
function withoutPlaceholder(list: Message[], body: string) {
  const i = list.findIndex((x) => x.pending && x.body === body);
  return i < 0 ? list : [...list.slice(0, i), ...list.slice(i + 1)];
}

export default function ConversationPage() {
  const { id } = useParams<{ id: string }>();
  const { channels, setActiveChannel, onMessage, me, profileMap, channelLabel, dmPartner, isAdmin, isStaff } = useHub();
  const channel = channels.find((c) => c.id === id);

  const [messages, setMessages] = useState<Message[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const keepOffset = useRef<number | null>(null);

  useEffect(() => {
    setActiveChannel(id);
    return () => setActiveChannel(null);
  }, [id, setActiveChannel]);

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
          // My own message can arrive live before the send request returns: swap out its placeholder.
          const rest = m.user_id === me.id ? withoutPlaceholder(prev, m.body) : prev;
          return [...rest, m].sort(byCreated);
        });
      }),
    [id, onMessage, me.id],
  );

  // Stay pinned to the newest message unless the user scrolled up.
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

  function send() {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    stickToBottom.current = true;
    const now = new Date().toISOString();
    const temp: Message = {
      id: `tmp-${++tempSeq}`,
      channel_id: id, user_id: me.id, body: text,
      created_at: now, edited_at: null, updated_at: now, pending: true,
    };
    setMessages((prev) => (prev ? [...prev, temp] : prev));
    deliver(temp);
  }

  /** Save a placeholder message on the server; it shows instantly and turns solid when saved. */
  async function deliver(temp: Message) {
    try {
      const { message } = await api<{ message: Message }>(`/api/channels/${id}/messages`, { body: { body: temp.body } });
      setMessages((prev) => {
        if (!prev) return prev;
        const rest = prev.filter((x) => x.id !== temp.id);
        return rest.some((x) => x.id === message.id) ? rest : [...rest, message].sort(byCreated);
      });
    } catch {
      setMessages((prev) => prev?.map((x) => (x.id === temp.id ? { ...x, pending: false, failed: true } : x)) ?? prev);
    }
  }

  function retry(m: Message) {
    const again = { ...m, pending: true, failed: false };
    setMessages((prev) => prev?.map((x) => (x.id === m.id ? again : x)) ?? prev);
    deliver(again);
  }

  async function saveEdit() {
    if (!editing?.body.trim()) return;
    const { message } = await api<{ message: Message }>(`/api/messages/${editing.id}`, { method: "PATCH", body: { body: editing.body.trim() } });
    setMessages((prev) => prev?.map((x) => (x.id === message.id ? message : x)) ?? prev);
    setEditing(null);
    setSelected(null);
  }

  async function remove(m: Message) {
    if (m.failed) {
      setMessages((prev) => prev?.filter((x) => x.id !== m.id) ?? prev);
      return;
    }
    if (!confirm("Delete this message?")) return;
    await api(`/api/messages/${m.id}`, { method: "DELETE" });
    setMessages((prev) => prev?.filter((x) => x.id !== m.id) ?? prev);
    setSelected(null);
  }

  if (error) return <div className="p-8 text-sm text-red-700">{error}</div>;
  if (!channel || !messages) return <Spinner />;

  const partner = channel.is_dm ? dmPartner(channel) : undefined;
  const readOnly = channel.name === "announcements" && !isStaff;
  const ChannelIcon = channel.name === "announcements" ? Megaphone : Hash;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-16 shrink-0 items-center gap-2 border-b border-line bg-cream/90 px-2 backdrop-blur sm:px-5">
        <Link href="/hub/chat" className="icon-btn lg:hidden" aria-label="Back to chats">
          <ArrowLeft size={20} />
        </Link>
        {partner ? (
          <Avatar profile={partner} size={36} />
        ) : (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-lime"><ChannelIcon size={18} /></span>
        )}
        <div className="min-w-0 pl-1">
          <h1 className="truncate text-[16px] font-bold tracking-tight">{channel.is_dm ? channelLabel(channel) : channel.name}</h1>
          <p className="truncate text-xs text-muted">{channel.is_dm ? partner?.title || partner?.email : channel.description}</p>
        </div>
      </header>

      <div ref={scroller} onScroll={onScroll} className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        {hasMore && (
          <div className="mb-4 text-center">
            <button className="btn-outline btn-sm" onClick={loadOlder}>Load older messages</button>
          </div>
        )}
        {messages.length === 0 && (
          <div className="mx-auto max-w-sm py-16 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-lime"><ChannelIcon size={24} /></span>
            <p className="mt-4 text-xl font-bold tracking-tight">
              Welcome to <span className="serif-accent">{channel.is_dm ? partner?.full_name : `#${channel.name}`}</span>
            </p>
            <p className="mt-1 text-sm text-muted">This is the very beginning of the conversation. Say hello 👋</p>
          </div>
        )}
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const newDay = !prev || localDate(new Date(prev.created_at)) !== localDate(new Date(m.created_at));
          const grouped =
            !newDay && !!prev && prev.user_id === m.user_id && m.user_id !== null &&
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
                onStartEdit={() => setEditing({ id: m.id, body: m.body })}
                onDelete={() => remove(m)}
                onRetry={() => retry(m)}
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
      </div>

      <div className="pb-safe shrink-0 border-t border-line bg-cream/90 px-3 pt-3 backdrop-blur sm:px-6">
        {readOnly ? (
          <p className="mb-3 rounded-2xl bg-cream-2 px-4 py-3 text-center text-sm text-muted">Only mentors and admins can post announcements.</p>
        ) : (
          <div className="mb-3">
            <Composer
              value={draft}
              onChange={setDraft}
              onSend={send}
              placeholder={channel.is_dm ? `Message ${partner?.full_name ?? ""}` : `Message #${channel.name}`}
            />
            <p className="mt-1.5 hidden pl-4 text-[11px] text-faint sm:block">Enter to send · Shift + Enter for a new line</p>
          </div>
        )}
      </div>
    </div>
  );
}
