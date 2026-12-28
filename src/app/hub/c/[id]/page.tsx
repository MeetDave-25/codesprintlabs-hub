"use client";

import { ArrowLeft, Hash, Megaphone } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Composer } from "@/components/chat/Composer";
import { MessageStream } from "@/components/chat/MessageStream";
import { ThreadPane } from "@/components/chat/ThreadPane";
import { mergeLive, useSend } from "@/components/chat/useSend";
import { useHub } from "@/components/hub/HubContext";
import { Avatar, Spinner } from "@/components/ui";
import { api, cached, load } from "@/lib/api-client";
import { encodeMentions } from "@/lib/mentions";
import type { Message } from "@/lib/types";

export default function ConversationPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { channels, setActiveChannel, onMessage, me, profiles, channelLabel, dmPartner, isStaff, online } = useHub();
  const channel = channels.find((c) => c.id === id);

  // Paint the conversation from the last copy at once; the fresh one replaces it when it lands.
  const lastCopy = (cid: string) => cached<{ messages: Message[]; hasMore: boolean }>(`/api/channels/${cid}/messages`);
  const [messages, setMessages] = useState<Message[] | null>(() => lastCopy(id)?.messages ?? null);
  const [hasMore, setHasMore] = useState(() => lastCopy(id)?.hasMore ?? false);
  const [shownId, setShownId] = useState(id);
  if (shownId !== id) {
    // Switched to another conversation without leaving the page.
    setShownId(id);
    setMessages(lastCopy(id)?.messages ?? null);
    setHasMore(lastCopy(id)?.hasMore ?? false);
  }
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const keepOffset = useRef<number | null>(null);
  const { send, retry } = useSend(id, null, me.id, setMessages);

  useEffect(() => {
    setActiveChannel(id);
    return () => setActiveChannel(null);
  }, [id, setActiveChannel]);

  useEffect(() => {
    let cancelled = false;
    stickToBottom.current = true;
    load<{ messages: Message[]; hasMore: boolean }>(`/api/channels/${id}/messages`)
      .then((res) => {
        if (cancelled) return;
        setMessages(res.messages);
        setHasMore(res.hasMore);
        setError(null);
      })
      .catch((err) => !cancelled && setError((err as Error).message));
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Live updates. Thread replies belong to the thread panel; their first message
  // gets its own live update here (new reply count).
  useEffect(
    () =>
      onMessage((m) => {
        if (m.channel_id !== id || m.parent_id) return;
        setMessages((prev) => (prev ? mergeLive(prev, m, me.id) : prev));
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

  function submit() {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    stickToBottom.current = true;
    send(encodeMentions(text, profiles));
  }

  if (error) return <div className="p-8 text-sm text-red-700">{error}</div>;
  if (!channel || !messages) return <Spinner />;

  const partner = channel.is_dm ? dmPartner(channel) : undefined;
  const partnerOnline = partner && partner.id !== me.id ? online.has(partner.id) : undefined;
  const readOnly = channel.name === "announcements" && !isStaff;
  const ChannelIcon = channel.name === "announcements" ? Megaphone : Hash;
  const here = channel.is_dm ? 0 : online.size;
  const subtitle = channel.is_dm
    ? partnerOnline
      ? "Active now"
      : partner?.title || partner?.email
    : channel.description;
  const people = channel.is_dm ? profiles.filter((p) => channel.channel_members?.some((m) => m.user_id === p.id)) : profiles;

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center gap-2 border-b border-line bg-cream/90 px-2 backdrop-blur sm:px-5">
          <Link href="/hub/chat" className="icon-btn lg:hidden" aria-label="Back to chats">
            <ArrowLeft size={20} />
          </Link>
          {partner ? (
            <Avatar profile={partner} size={36} online={partnerOnline} />
          ) : (
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-lime"><ChannelIcon size={18} /></span>
          )}
          <div className="min-w-0 flex-1 pl-1">
            <h1 className="truncate text-[16px] font-bold tracking-tight">{channel.is_dm ? channelLabel(channel) : channel.name}</h1>
            <p className={partnerOnline ? "truncate text-xs font-medium text-emerald-700" : "truncate text-xs text-muted"}>{subtitle}</p>
          </div>
          {here > 0 && (
            <span className="pill hidden shrink-0 sm:inline-flex" title="People with the hub open right now">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> {here} online
            </span>
          )}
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
          <MessageStream
            messages={messages}
            setMessages={setMessages}
            onRetry={retry}
            onOpenThread={(m) => {
              // A history entry, so the phone's Back button/gesture closes the thread.
              sessionStorage.setItem("thread-pushed", m.id);
              router.push(`/hub/c/${id}?thread=${m.id}`, { scroll: false });
            }}
          />
        </div>

        <div className="pb-safe shrink-0 border-t border-line bg-cream/90 px-3 pt-3 backdrop-blur sm:px-6">
          {readOnly ? (
            <p className="mb-3 rounded-2xl bg-cream-2 px-4 py-3 text-center text-sm text-muted">
              Only mentors and admins can post announcements. You can still react and reply in threads.
            </p>
          ) : (
            <div className="mb-3">
              <Composer
                value={draft}
                onChange={setDraft}
                onSend={submit}
                people={people}
                online={online}
                placeholder={channel.is_dm ? `Message ${partner?.full_name ?? ""}` : `Message #${channel.name}`}
              />
              <p className="mt-1.5 hidden pl-4 text-[11px] text-faint sm:block">Enter to send · Shift + Enter for a new line · @ to mention</p>
            </div>
          )}
        </div>
      </div>

      <Suspense fallback={null}>
        <ThreadPane channelId={id} title={channel.is_dm ? channelLabel(channel) : `#${channel.name}`} />
      </Suspense>
    </div>
  );
}
