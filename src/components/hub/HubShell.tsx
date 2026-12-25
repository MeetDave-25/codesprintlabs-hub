"use client";

import { Bell, WifiOff } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { Avatar, Spinner } from "@/components/ui";
import { api, cached, claimApiCache } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { type Boot, HubProvider, useHub } from "./HubContext";
import { useOnline } from "@/lib/install";
import { InstallSheet } from "./InstallApp";
import { MobileNav } from "./MobileNav";
import { NotificationCenter } from "./NotificationCenter";
import { NotificationsSheet } from "./NotificationSettings";
import { PendingScreen } from "./PendingScreen";
import { MenuSheet, NewChannelSheet, NewDmSheet, ProfileSheet } from "./sheets";
import { Sidebar } from "./Sidebar";
import { SprintPill, SprintProvider } from "@/components/sprint/Sprint";

export type SheetName = "channel" | "dm" | "profile" | "menu" | "notifications" | "install";

/**
 * Loads the signed-in user (and the lists the hub needs) in one request, gates on
 * approval, then renders the workspace. On return visits it paints at once from the
 * last copy and swaps in the fresh one when it arrives.
 */
export function HubShell({ children }: { children: React.ReactNode }) {
  const [boot, setBoot] = useState<Boot | null>(null);

  useEffect(() => {
    let fresh = false;
    // The cache lives in localStorage, so read it after mount (the server has none).
    Promise.resolve().then(() => {
      const last = cached<Boot>("/api/boot");
      if (!fresh && last?.user) setBoot(last);
    });
    api<Boot>("/api/boot")
      .then((b) => {
        fresh = true;
        claimApiCache(b.user.id);
        setBoot(b);
      })
      .catch(() => {
        if (!cached<Boot>("/api/boot")) window.location.href = "/login";
      });
  }, []);

  if (!boot) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-4">
        <LogoMark className="h-11 w-11 animate-pulse rounded-xl" />
        <Spinner label="Opening your workspace…" className="min-h-0 flex-none" />
      </div>
    );
  }
  if (boot.user.status !== "approved") return <PendingScreen me={boot.user} />;

  return (
    <HubProvider boot={boot}>
      <SprintProvider>
        <Workspace>{children}</Workspace>
      </SprintProvider>
    </HubProvider>
  );
}

function Workspace({ children }: { children: React.ReactNode }) {
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const pathname = usePathname();
  const { me, isStaff } = useHub();
  const online = useOnline();
  // Conversations get the full screen on mobile (their own header + composer).
  const inConversation = pathname.startsWith("/hub/c/");

  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar openSheet={setSheet} />

      <div className="flex min-w-0 flex-1 flex-col">
        {!inConversation && (
          <header className="flex h-14 shrink-0 items-center justify-between border-b border-line bg-cream/90 px-4 backdrop-blur lg:hidden">
            <span className="inline-flex items-center gap-2">
              <LogoMark />
              <span className="text-[15px] font-bold tracking-tight">Intern Hub</span>
            </span>
            <span className="flex items-center gap-1">
              {!isStaff && <SprintPill className="mr-1" />}
              <button onClick={() => setSheet("notifications")} aria-label="Notifications" className="icon-btn">
                <Bell size={20} />
              </button>
              <button onClick={() => setSheet("profile")} aria-label="Your profile" className="rounded-[30%]">
                <Avatar profile={me} size={34} />
              </button>
            </span>
          </header>
        )}

        {!online && (
          <div className="flex shrink-0 items-center justify-center gap-2 bg-ink px-4 py-2 text-xs font-medium text-cream" role="status">
            <WifiOff size={14} className="text-lime" /> You&apos;re offline. Reconnecting when your internet is back…
          </div>
        )}

        <main
          className={cn(
            "dot-grid min-h-0 flex-1",
            inConversation ? "flex flex-col" : // Ends above the phone tab bar (4rem + its border), so nothing hides behind it.
              "scroll-thin mb-[calc(4rem+1px+env(safe-area-inset-bottom))] overflow-y-auto overflow-x-clip lg:mb-0",
          )}
        >
          {children}
        </main>
      </div>

      {!inConversation && <MobileNav onMenu={() => setSheet("menu")} />}

      {sheet === "channel" && <NewChannelSheet onClose={() => setSheet(null)} />}
      {sheet === "dm" && <NewDmSheet onClose={() => setSheet(null)} />}
      {sheet === "profile" && <ProfileSheet onClose={() => setSheet(null)} />}
      {sheet === "menu" && <MenuSheet onClose={() => setSheet(null)} openSheet={setSheet} />}
      {sheet === "notifications" && <NotificationsSheet onClose={() => setSheet(null)} />}
      {sheet === "install" && <InstallSheet onClose={() => setSheet(null)} />}
      <NotificationCenter />
    </div>
  );
}
