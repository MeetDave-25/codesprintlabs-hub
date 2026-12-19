"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive, NAV } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { useHub } from "./HubContext";

/** Bottom tab bar for phones and tablets (hidden on lg+). */
export function MobileNav({ onMenu }: { onMenu: () => void }) {
  const pathname = usePathname();
  const { unread, isStaff, profiles } = useHub();
  const tabs = NAV.filter((n) => !n.staffOnly);
  const pending = isStaff && profiles.some((p) => p.status === "pending");

  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-cream/95 backdrop-blur-md lg:hidden" aria-label="Main">
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {tabs.map((t) => {
          const active = isActive(pathname, t.href);
          const Icon = t.icon;
          const badge = t.href === "/hub/chat" && unread.size > 0;
          return (
            <Link key={t.href} href={t.href} className="flex min-h-16 flex-col items-center justify-center gap-1" aria-current={active ? "page" : undefined}>
              <span className={cn("relative grid h-8 w-14 place-items-center rounded-full transition", active ? "bg-lime text-ink" : "text-muted")}>
                <Icon size={20} strokeWidth={active ? 2.4 : 2} />
                {badge && <span className="absolute top-0.5 right-3 h-2 w-2 rounded-full bg-ink ring-2 ring-cream" />}
              </span>
              <span className={cn("text-[11px]", active ? "font-semibold text-ink" : "text-muted")}>{t.short}</span>
            </Link>
          );
        })}
        <button onClick={onMenu} className="flex min-h-16 flex-col items-center justify-center gap-1">
          <span className="relative grid h-8 w-14 place-items-center rounded-full text-muted">
            <Menu size={20} />
            {pending && <span className="absolute top-0.5 right-3 h-2 w-2 rounded-full bg-ink ring-2 ring-cream" />}
          </span>
          <span className="text-[11px] text-muted">More</span>
        </button>
      </div>
    </nav>
  );
}
