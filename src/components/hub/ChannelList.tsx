"use client";

import { Hash, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Avatar } from "@/components/ui";
import { cn } from "@/lib/utils";
import { useHub, warmConversation } from "./HubContext";

/**
 * Channels + DMs. `variant="dark"` is used in the desktop sidebar,
 * `variant="light"` on the mobile Chat screen.
 */
export function ChannelList({
  variant,
  onNewChannel,
  onNewDm,
}: {
  variant: "dark" | "light";
  onNewChannel?: () => void;
  onNewDm: () => void;
}) {
  const { me, channels, unread, dmPartner, isStaff, online } = useHub();
  const pathname = usePathname();
  const dark = variant === "dark";
  const publicChannels = channels.filter((c) => !c.is_dm);
  const dms = channels.filter((c) => c.is_dm);

  const row = (active: boolean, isUnread: boolean) =>
    cn(
      "flex items-center gap-2.5 rounded-xl px-3 transition",
      dark ? "min-h-9 text-[14px]" : "min-h-12 text-[15px]",
      dark
        ? active
          ? "bg-lime font-semibold text-ink"
          : cn("text-cream/65 hover:bg-white/5 hover:text-cream", isUnread && "font-semibold text-cream")
        : active
          ? "bg-ink text-cream"
          : cn("hover:bg-cream-2", isUnread && "font-semibold"),
    );

  const heading = (title: string, onAdd?: () => void, label?: string) => (
    <div className={cn("flex items-center justify-between px-3 pb-1", dark ? "pt-5" : "pt-6")}>
      <span className={cn("text-[11px] font-semibold tracking-wider uppercase", dark ? "text-cream/40" : "text-muted")}>{title}</span>
      {onAdd && (
        <button
          onClick={onAdd}
          aria-label={label}
          title={label}
          className={cn("grid h-7 w-7 place-items-center rounded-lg transition", dark ? "text-cream/50 hover:bg-white/10 hover:text-cream" : "text-muted hover:bg-cream-2")}
        >
          <Plus size={16} />
        </button>
      )}
    </div>
  );

  const dot = <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-lime ring-2 ring-lime/30" />;

  return (
    <div>
      {heading("Channels", isStaff ? onNewChannel : undefined, "Create channel")}
      <div className="space-y-0.5">
        {publicChannels.map((c) => {
          const href = `/hub/c/${c.id}`;
          const active = pathname === href;
          const isUnread = unread.has(c.id) && !active;
          return (
            <Link key={c.id} href={href} onPointerDown={() => warmConversation(c.id)} onPointerEnter={() => warmConversation(c.id)} className={row(active, isUnread)}>
              <Hash size={dark ? 15 : 18} className="shrink-0 opacity-70" />
              <span className="truncate">{c.name}</span>
              {isUnread && dot}
            </Link>
          );
        })}
      </div>

      {heading("Direct messages", onNewDm, "New message")}
      <div className="space-y-0.5">
        {dms.map((c) => {
          const p = dmPartner(c);
          const href = `/hub/c/${c.id}`;
          const active = pathname === href;
          const isUnread = unread.has(c.id) && !active;
          return (
            <Link key={c.id} href={href} onPointerDown={() => warmConversation(c.id)} onPointerEnter={() => warmConversation(c.id)} className={row(active, isUnread)}>
              <Avatar profile={p} size={dark ? 22 : 30} online={p && p.id !== me.id ? online.has(p.id) : undefined} />
              <span className="truncate">{p ? (p.id === me.id ? `${p.full_name} (you)` : p.full_name) : "…"}</span>
              {isUnread && dot}
            </Link>
          );
        })}
        {dms.length === 0 && (
          <button onClick={onNewDm} className={cn("px-3 py-1.5 text-left text-[13px]", dark ? "text-cream/40 hover:text-cream" : "text-muted")}>
            Start a conversation →
          </button>
        )}
      </div>
    </div>
  );
}
