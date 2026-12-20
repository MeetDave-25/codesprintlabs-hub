"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui";
import { decodeMentions, mentionsUser } from "@/lib/mentions";
import type { Message, Profile } from "@/lib/types";
import { useHub } from "./HubContext";

interface Toast {
  id: string;
  title: string;
  body: string;
  href: string;
  author: Profile | null | undefined;
}

const BASE_TITLE = "Intern Hub · CodeSprint Labs";
const SHOW_MS = 6000;

/** Short, soft two-note chime (Web Audio, no sound file needed). */
let audio: AudioContext | null = null;
export function chime() {
  try {
    audio ??= new AudioContext();
    const now = audio.currentTime;
    [880, 1320].forEach((freq, i) => {
      const osc = audio!.createOscillator();
      const gain = audio!.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const t = now + i * 0.09;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(gain).connect(audio!.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  } catch {
    // audio not allowed yet (no tap on the page so far): stay silent
  }
}

const plain = (s: string) => s.replace(/[*_`>#]/g, "").replace(/\s+/g, " ").trim();

/**
 * Slack-style pop-ups while the hub is open: new messages, DMs and daily reports.
 * (When the hub is closed or in the background, Web Push notifications take over.)
 * Also keeps an unread count in the tab title and opens links from tapped notifications.
 */
export function NotificationCenter() {
  const { onMessage, me, isStaff, prefs, profileMap, channels, channelLabel, isActiveChannel, isActiveThread, unread } = useHub();
  const router = useRouter();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seen = useRef(new Set<string>());
  // Who started / replied in each thread, so I hear about replies in threads I'm part of.
  const threads = useRef(new Map<string, { user_id: string | null; reply_users: string[] }>());
  const ctx = useRef({ prefs, profileMap, channels, channelLabel, isStaff });
  useEffect(() => {
    ctx.current = { prefs, profileMap, channels, channelLabel, isStaff };
  });

  const dismiss = useCallback((id: string) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const show = useCallback(
    (toast: Toast) => {
      setToasts((t) => [toast, ...t.filter((x) => x.id !== toast.id)].slice(0, 3));
      setTimeout(() => dismiss(toast.id), SHOW_MS);
      if (ctx.current.prefs.sound) chime();
    },
    [dismiss],
  );

  useEffect(
    () =>
      onMessage((m: Message) => {
        if (!m.parent_id) threads.current.set(m.id, { user_id: m.user_id, reply_users: m.reply_users ?? [] });
        if (m.user_id === me.id || m.edited_at || m.deleted || seen.current.has(m.id)) return;
        seen.current.add(m.id);
        if (Date.now() - new Date(m.created_at).getTime() > 120_000) return; // catch-up after reconnect: not "new"
        if (document.visibilityState !== "visible") return; // push notification handles it

        const { prefs, profileMap, channels, channelLabel, isStaff } = ctx.current;
        const channel = channels.find((c) => c.id === m.channel_id);
        const isDm = channel ? channel.is_dm : true; // unknown channel = someone just opened a DM with me
        const bot = m.user_id === null;
        const where = channel && !channel.is_dm ? ` in ${channelLabel(channel)}` : "";
        const text = plain(decodeMentions(m.body, profileMap)).slice(0, 180);
        const mentioned = mentionsUser(m.body, me.id);

        if (m.parent_id) {
          // A reply: tell me if I'm mentioned or already in that thread (and not looking at it).
          const parentId = m.parent_id;
          if (isActiveThread(parentId) || !prefs.mentions) return;
          setTimeout(() => {
            // The thread's own update (with its reply list) arrives right after the reply.
            const t = threads.current.get(parentId);
            const involved = mentioned || t?.user_id === me.id || !!t?.reply_users.includes(me.id);
            if (!involved) return;
            const author = profileMap.get(m.user_id!);
            show({
              id: m.id,
              title: mentioned ? `@ ${author?.full_name ?? "Someone"} mentioned you${where}` : `↩ ${author?.full_name ?? "Someone"} replied in a thread${where}`,
              body: text,
              href: `/hub/c/${m.channel_id}?thread=${parentId}`,
              author,
            });
          }, 500);
          return;
        }
        if (isActiveChannel(m.channel_id)) return; // already looking at it
        if (mentioned && prefs.mentions) {
          const author = profileMap.get(m.user_id!);
          show({ id: m.id, title: `@ ${author?.full_name ?? "Someone"} mentioned you${where}`, body: text, href: `/hub/c/${m.channel_id}`, author });
          return;
        }
        if (bot ? !(isStaff && prefs.reports) : isDm ? !prefs.dms : !prefs.channels) return;

        const author = bot ? null : profileMap.get(m.user_id!);
        const title = bot
          ? "📝 New daily report"
          : isDm
            ? author?.full_name ?? "New message"
            : `${author?.full_name ?? "Someone"} in ${channel ? channelLabel(channel) : "a channel"}`;
        show({ id: m.id, title, body: text, href: `/hub/c/${m.channel_id}`, author });
      }),
    [onMessage, me.id, isActiveChannel, isActiveThread, show],
  );

  // Unread count in the browser tab, and as a badge on the installed app's icon.
  useEffect(() => {
    document.title = unread.size ? `(${unread.size}) ${BASE_TITLE}` : BASE_TITLE;
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (unread.size) nav.setAppBadge?.(unread.size).catch(() => {});
    else nav.clearAppBadge?.().catch(() => {});
  }, [unread]);

  // A tapped push notification asks the open hub to go to that conversation.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onSwMessage = (e: MessageEvent) => {
      if (e.data?.type === "navigate" && typeof e.data.url === "string") {
        const u = new URL(e.data.url);
        router.push(u.pathname + u.search);
      }
    };
    navigator.serviceWorker.addEventListener("message", onSwMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onSwMessage);
  }, [router]);

  if (!toasts.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-2 p-3 sm:items-end sm:p-4" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="toast-in pointer-events-auto flex w-full max-w-sm cursor-pointer items-start gap-3 rounded-3xl bg-ink p-3.5 pr-2 text-cream shadow-2xl ring-1 ring-white/10"
          onClick={() => {
            dismiss(t.id);
            router.push(t.href);
          }}
        >
          <Avatar profile={t.author ?? null} size={38} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{t.title}</p>
            <p className="line-clamp-2 text-[13px] leading-snug text-cream/70">{t.body}</p>
          </div>
          <button
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-cream/50 hover:bg-white/10 hover:text-cream"
            aria-label="Dismiss"
            onClick={(e) => {
              e.stopPropagation();
              dismiss(t.id);
            }}
          >
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
