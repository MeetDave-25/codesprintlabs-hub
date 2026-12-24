"use client";

import { Hash, Megaphone, PenSquare, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Avatar } from "@/components/ui";
import { decodeMentions } from "@/lib/mentions";
import type { Channel } from "@/lib/types";
import { cn, formatTime, localDate } from "@/lib/utils";
import { useHub, warmConversation } from "./HubContext";

function when(iso: string) {
  const d = new Date(iso);
  if (localDate(d) === localDate()) return formatTime(iso);
  const days = (Date.now() - d.getTime()) / 86_400_000;
  if (days < 6) return d.toLocaleDateString(undefined, { weekday: "short" });
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/**
 * Phone-first chat inbox: every conversation with its latest message, newest first
 * (like WhatsApp / Slack mobile), a search box, and a big "new message" button.
 */
export function ChatInbox({ onNewDm, onNewChannel }: { onNewDm: () => void; onNewChannel: () => void }) {
  const { me, channels, unread, dmPartner, channelLabel, profileMap, online, isStaff } = useHub();
  const [q, setQ] = useState("");

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return channels
      .filter((c) => !term || channelLabel(c).toLowerCase().includes(term))
      .sort((a, b) => (b.last?.created_at ?? "").localeCompare(a.last?.created_at ?? "") || channelLabel(a).localeCompare(channelLabel(b)));
  }, [channels, q, channelLabel]);

  const preview = (c: Channel) => {
    if (!c.last) return c.is_dm ? "Say hello 👋" : c.description || "No messages yet";
    const who = c.last.user_id === null ? "Report Bot" : c.last.user_id === me.id ? "You" : c.is_dm ? "" : profileMap.get(c.last.user_id)?.full_name.split(" ")[0];
    const text = decodeMentions(c.last.body, profileMap).replace(/\s+/g, " ");
    return who ? `${who}: ${text}` : text;
  };

  return (
    <div className="relative">
      <div className="sticky top-0 z-10 bg-cream/90 px-4 pt-3 pb-2 backdrop-blur sm:px-6">
        <label className="flex h-12 items-center gap-2.5 rounded-2xl border border-line bg-paper px-4 focus-within:border-ink">
          <Search size={18} className="text-faint" />
          <input
            type="search"
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-faint"
            placeholder="Search chats"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      </div>

      <ul className="px-2 pb-28 sm:px-4 lg:pb-6">
        {list.map((c) => {
          const partner = c.is_dm ? dmPartner(c) : undefined;
          const isUnread = unread.has(c.id);
          const Icon = c.name === "announcements" ? Megaphone : Hash;
          return (
            <li key={c.id}>
              <Link href={`/hub/c/${c.id}`} onPointerDown={() => warmConversation(c.id)} onPointerEnter={() => warmConversation(c.id)} className="flex min-h-[72px] items-center gap-3 rounded-2xl px-2 py-2 transition active:bg-cream-2 hover:bg-cream-2/70">
                {partner ? (
                  <Avatar profile={partner} size={48} online={partner.id !== me.id ? online.has(partner.id) : undefined} />
                ) : (
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[30%] bg-lime">
                    <Icon size={22} />
                  </span>
                )}
                <span className="min-w-0 flex-1 border-b border-line pb-2.5 pt-1">
                  <span className="flex items-baseline gap-2">
                    <span className={cn("min-w-0 flex-1 truncate text-[16px]", isUnread ? "font-bold" : "font-semibold")}>
                      {c.is_dm ? channelLabel(c) : c.name}
                    </span>
                    {c.last && (
                      <span className={cn("shrink-0 text-xs", isUnread ? "font-semibold text-ink" : "text-faint")}>{when(c.last.created_at)}</span>
                    )}
                  </span>
                  <span className="mt-0.5 flex items-center gap-2">
                    <span className={cn("min-w-0 flex-1 truncate text-sm", isUnread ? "font-medium text-ink" : "text-muted")}>{preview(c)}</span>
                    {isUnread && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-lime ring-4 ring-lime/25" aria-label="Unread" />}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
        {list.length === 0 && <li className="py-10 text-center text-sm text-muted">No chats match “{q}”.</li>}
      </ul>

      {isStaff && (
        <div className="px-4 pb-4 sm:px-6 lg:block">
          <button className="btn-outline btn-sm" onClick={onNewChannel}>
            <Plus size={15} /> New channel
          </button>
        </div>
      )}

      {/* Floating "new message" button (above the phone tab bar) */}
      <button
        onClick={onNewDm}
        aria-label="New message"
        className="fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 grid h-14 w-14 place-items-center rounded-2xl bg-ink text-lime shadow-xl transition active:scale-95 lg:static lg:mx-6 lg:mb-6 lg:inline-flex lg:h-11 lg:w-auto lg:gap-2 lg:rounded-full lg:px-5 lg:text-sm lg:font-semibold"
      >
        <PenSquare size={22} className="lg:h-4 lg:w-4" />
        <span className="hidden lg:inline">New message</span>
      </button>
    </div>
  );
}
