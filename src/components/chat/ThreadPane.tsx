"use client";

import { ArrowLeft, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { Spinner } from "@/components/ui";
import { api, cached } from "@/lib/api-client";
import { encodeMentions } from "@/lib/mentions";
import type { Message } from "@/lib/types";
import { Composer } from "./Composer";
import { MessageStream } from "./MessageStream";
import { mergeLive, useSend } from "./useSend";

/** UUID-ish check so a bad ?thread= never reaches the API. */
const ID_RE = /^[0-9a-f-]{36}$/i;

/**
 * The open thread (?thread=<first message id>): a side panel on wide screens,
 * full screen on phones. Replies sync live like the rest of chat.
 */
export function ThreadPane({ channelId, title }: { channelId: string; title: string }) {
  const params = useSearchParams();
  const raw = params.get("thread");
  const threadId = raw && ID_RE.test(raw) ? raw : null;
  if (!threadId) return null;
  return <Thread key={threadId} channelId={channelId} threadId={threadId} title={title} />;
}

function Thread({ channelId, threadId, title }: { channelId: string; threadId: string; title: string }) {
  const { me, profiles, online, onMessage, setActiveThread } = useHub();
  const router = useRouter();
  const pathname = usePathname();
  // Paint from the last copy of this thread (or at least its first message from the conversation).
  const [parent, setParent] = useState<Message | null>(
    () =>
      cached<{ parent: Message }>(`/api/messages/${threadId}/thread`)?.parent ??
      cached<{ messages: Message[] }>(`/api/channels/${channelId}/messages`)?.messages.find((m) => m.id === threadId) ??
      null,
  );
  const [replies, setReplies] = useState<Message[] | null>(
    () => cached<{ replies: Message[] }>(`/api/messages/${threadId}/thread`)?.replies ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const { send, retry } = useSend(channelId, threadId, me.id, setReplies);

  const close = () => {
    if (sessionStorage.getItem("thread-pushed") === threadId) {
      sessionStorage.removeItem("thread-pushed");
      router.back();
    } else {
      router.replace(pathname, { scroll: false });
    }
  };

  useEffect(() => {
    setActiveThread(threadId);
    return () => {
      setActiveThread(null);
      if (sessionStorage.getItem("thread-pushed") === threadId) sessionStorage.removeItem("thread-pushed");
    };
  }, [threadId, setActiveThread]);

  useEffect(() => {
    let cancelled = false;
    api<{ parent: Message; replies: Message[] }>(`/api/messages/${threadId}/thread`)
      .then((r) => {
        if (cancelled) return;
        setParent(r.parent);
        setReplies(r.replies);
      })
      .catch((err) => !cancelled && setError((err as Error).message));
    return () => {
      cancelled = true;
    };
  }, [threadId]);

  useEffect(
    () =>
      onMessage((m) => {
        if (m.id === threadId) {
          setParent(m.deleted ? null : m);
          if (m.deleted) setError("This thread was deleted.");
        } else if (m.parent_id === threadId) {
          setReplies((prev) => (prev ? mergeLive(prev, m, me.id) : prev));
        }
      }),
    [onMessage, threadId, me.id],
  );

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [replies]);

  // Esc closes the thread.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(e.target instanceof HTMLTextAreaElement && e.target.value)) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function submit() {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    stick.current = true;
    send(encodeMentions(text, profiles));
  }

  const setParentList = (fn: (prev: Message[] | null) => Message[] | null) =>
    setParent((p) => {
      const next = fn(p ? [p] : null);
      return next?.[0] ?? null;
    });

  return (
    <aside className="fixed inset-0 z-50 flex flex-col bg-cream lg:static lg:z-auto lg:w-[400px] lg:shrink-0 lg:border-l lg:border-line">
      <header className="flex h-16 shrink-0 items-center gap-2 border-b border-line bg-cream/90 px-2 backdrop-blur lg:px-4">
        <button className="icon-btn lg:hidden" onClick={close} aria-label="Back to conversation">
          <ArrowLeft size={20} />
        </button>
        <div className="min-w-0 flex-1 pl-1 lg:pl-0">
          <h2 className="text-[16px] font-bold tracking-tight">Thread</h2>
          <p className="truncate text-xs text-muted">{title}</p>
        </div>
        <button className="icon-btn hidden lg:grid" onClick={close} aria-label="Close thread">
          <X size={20} />
        </button>
      </header>

      <div
        ref={scroller}
        onScroll={() => {
          const el = scroller.current;
          if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 py-3"
      >
        {error ? (
          <p className="p-6 text-center text-sm text-muted">{error}</p>
        ) : !parent || !replies ? (
          <Spinner />
        ) : (
          <>
            <MessageStream messages={[parent]} setMessages={setParentList} onRetry={() => {}} dayDividers={false} />
            <div className="my-3 flex items-center gap-3 text-xs font-semibold text-muted">
              <span>{replies.length ? `${replies.length} ${replies.length === 1 ? "reply" : "replies"}` : "No replies yet"}</span>
              <span className="h-px flex-1 bg-line" />
            </div>
            <MessageStream messages={replies} setMessages={setReplies} onRetry={retry} dayDividers={false} />
          </>
        )}
      </div>

      {!error && (
        <div className="pb-safe shrink-0 border-t border-line bg-cream/90 px-3 pt-3 backdrop-blur">
          <div className="mb-3">
            <Composer value={draft} onChange={setDraft} onSend={submit} placeholder="Reply…" people={profiles} online={online} autoFocus compact />
          </div>
        </div>
      )}
    </aside>
  );
}
