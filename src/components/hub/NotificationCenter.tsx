"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui";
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
function chime() {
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
  const { onMessage, me, isStaff, prefs, profileMap, channels, channelLabel, isActiveChannel, unread } = useHub();
  const router = useRouter();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seen = useRef(new Set<string>());
  const ctx = useRef({ prefs, profileMap, channels, channelLabel, isStaff });
  useEffect(() => {
    ctx.current = { prefs, profileMap, channels, channelLabel, isStaff };
  });

  const dismiss = useCallback((id: string) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  useEffect(
    () =>
      onMessage((m: Message) => {
        if (m.user_id === me.id || m.edited_at || m.deleted || seen.current.has(m.id)) return;
        seen.current.add(m.id);
        if (Date.now() - new Date(m.created_at).getTime() > 120_000) return; // catch-up after reconnect: not "new"
        if (document.visibilityState !== "visible") return; // push notification handles it
        if (isActiveChannel(m.channel_id)) return; // already looking at it

        const { prefs, profileMap, channels, channelLabel, isStaff } = ctx.current;
        const channel = channels.find((c) => c.id === m.channel_id);
        const isDm = channel ? channel.is_dm : true; // unknown channel = someone just opened a DM with me
        const bot = m.user_id === null;
        if (bot ? !(isStaff && prefs.reports) : isDm ? !prefs.dms : !prefs.channels) return;

        const author = bot ? null : profileMap.get(m.user_id!);
        const title = bot
          ? "📝 New daily report"
          : isDm
            ? author?.full_name ?? "New message"
            : `${author?.full_name ?? "Someone"} in ${channel ? channelLabel(channel) : "a channel"}`;
        const toast: Toast = { id: m.id, title, body: plain(m.body).slice(0, 180), href: `/hub/c/${m.channel_id}`, author };
        setToasts((t) => [toast, ...t].slice(0, 3));
        setTimeout(() => dismiss(toast.id), SHOW_MS);
        if (prefs.sound) chime();
      }),
    [onMessage, me.id, isActiveChannel, dismiss],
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
      if (e.data?.type === "navigate" && typeof e.data.url === "string") router.push(new URL(e.data.url).pathname);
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
