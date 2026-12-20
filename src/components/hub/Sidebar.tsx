"use client";

import { Bell, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { Avatar } from "@/components/ui";
import { isActive, navFor } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { ChannelList } from "./ChannelList";
import { InstallSidebarButton } from "./InstallApp";
import { useHub } from "./HubContext";
import type { SheetName } from "./HubShell";
import { SprintingNow, SprintPill, useSprint } from "@/components/sprint/Sprint";

/** Desktop sidebar (lg and up). Dark, like the "lab" sections of codesprintlabs.com. */
export function Sidebar({ openSheet }: { openSheet: (s: SheetName) => void }) {
  const { me, isStaff } = useHub();
  const pathname = usePathname();
  const { live } = useSprint();

  return (
    <aside className="hidden w-[272px] shrink-0 flex-col bg-ink lg:flex">
      <div className="flex items-center justify-between gap-2 px-5 pt-5 pb-4">
        <Logo dark />
        {!isStaff && <SprintPill dark />}
      </div>

      <nav className="scroll-dark flex-1 overflow-y-auto px-3 pb-4">
        <div className="space-y-0.5">
          {navFor(isStaff).filter((n) => n.href !== "/hub/chat").map((n) => {
            const active = isActive(pathname, n.href);
            const Icon = n.icon;
            return (
              <Link
                key={n.href}
                href={n.href}
                className={cn(
                  "flex min-h-10 items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition",
                  active ? "bg-lime text-ink" : "text-cream/70 hover:bg-white/5 hover:text-cream",
                )}
              >
                <Icon size={18} strokeWidth={2} />
                {n.label}
              </Link>
            );
          })}
        </div>

        {live.length > 0 && (
          <div className="mt-5">
            <p className="mb-1 flex items-center gap-2 px-3 text-[11px] font-semibold tracking-wider text-cream/40 uppercase">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-lime" /> Sprinting now
            </p>
            <SprintingNow dark limit={5} />
          </div>
        )}

        <ChannelList variant="dark" onNewChannel={() => openSheet("channel")} onNewDm={() => openSheet("dm")} />
      </nav>

      <InstallSidebarButton />
      <div className="m-3 flex items-center gap-2">
        <button onClick={() => openSheet("profile")} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl bg-white/5 p-3 text-left transition hover:bg-white/10">
          <Avatar profile={me} size={36} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-cream">{me.full_name}</span>
            <span className="block truncate text-xs text-cream/50 capitalize">{me.title || me.role}</span>
          </span>
          <Settings size={17} className="text-cream/50" />
        </button>
        <button onClick={() => openSheet("notifications")} title="Notifications" aria-label="Notifications"
          className="grid h-[60px] w-12 shrink-0 place-items-center rounded-2xl bg-white/5 text-cream/70 transition hover:bg-white/10 hover:text-lime">
          <Bell size={18} />
        </button>
      </div>
    </aside>
  );
}
