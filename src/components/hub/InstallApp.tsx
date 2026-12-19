"use client";

import { ChevronRight, Download, Share, Smartphone, SquarePlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Sheet } from "@/components/ui";
import { useInstall } from "@/lib/install";
import { cn } from "@/lib/utils";

/** Steps for iPhone / iPad, where Safari has no install button. */
export function IosInstallSteps({ dark = false }: { dark?: boolean }) {
  return (
    <ol className={cn("space-y-2 text-sm", dark ? "text-cream/75" : "text-muted")}>
      <li className="flex items-center gap-2"><Num dark={dark}>1</Num> Open this page in <b>Safari</b></li>
      <li className="flex items-center gap-2"><Num dark={dark}>2</Num> Tap <Share size={15} className="inline" /> <b>Share</b> at the bottom</li>
      <li className="flex items-center gap-2"><Num dark={dark}>3</Num> Tap <SquarePlus size={15} className="inline" /> <b>Add to Home Screen</b>, then <b>Add</b></li>
    </ol>
  );
}

function Num({ children, dark }: { children: React.ReactNode; dark: boolean }) {
  return <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold", dark ? "bg-lime text-ink" : "bg-ink text-lime")}>{children}</span>;
}

/** Sheet explaining how to install (opened from the menu on iPhone). */
export function InstallSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet open onClose={onClose} title="Install the app">
      <div className="rounded-3xl bg-ink p-5 text-cream">
        <p className="flex items-center gap-2 font-semibold"><Smartphone size={18} className="text-lime" /> Intern Hub on your home screen</p>
        <p className="mt-1 mb-4 text-sm text-cream/60">Opens full screen like an app, and lets you get notifications on iPhone.</p>
        <IosInstallSteps dark />
      </div>
    </Sheet>
  );
}

/** Menu row: installs directly where the browser allows it, otherwise shows the steps. */
export function InstallMenuRow({ onShowSteps, className }: { onShowSteps: () => void; className?: string }) {
  const { state, install } = useInstall();
  if (state === "installed" || state === "unavailable") return null;
  return (
    <button onClick={() => (state === "available" ? install() : onShowSteps())}
      className={cn("flex min-h-14 w-full items-center gap-3 rounded-3xl border border-line px-4 text-left hover:bg-cream-2", className)}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-lime"><Download size={18} /></span>
      <span className="flex-1">
        <span className="block font-medium">Install the app</span>
        <span className="block text-xs text-muted">Home screen, full screen, notifications</span>
      </span>
      <ChevronRight size={18} className="text-faint" />
    </button>
  );
}

/** Small sidebar button (desktop Chrome / Edge). */
export function InstallSidebarButton() {
  const { state, install } = useInstall();
  if (state !== "available") return null;
  return (
    <button onClick={install} className="mx-3 mb-1 flex items-center gap-2 rounded-2xl bg-lime/10 px-3 py-2.5 text-sm font-medium text-lime transition hover:bg-lime/20">
      <Download size={16} /> Install the hub app
    </button>
  );
}

/** Home card for browsers with an install button (Android, desktop Chrome/Edge). */
export function InstallCard() {
  const { state, install } = useInstall();
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    queueMicrotask(() => setHidden(localStorage.getItem("csl-install-card") === "hidden"));
  }, []);
  if (hidden || state !== "available") return null;
  const hide = () => {
    localStorage.setItem("csl-install-card", "hidden");
    setHidden(true);
  };
  return (
    <div className="relative flex items-start gap-3 rounded-3xl bg-ink p-4 text-cream">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-lime text-ink"><Smartphone size={19} /></span>
      <div className="min-w-0 flex-1 pr-6">
        <p className="font-semibold">Install the Intern Hub app</p>
        <p className="text-sm text-cream/60">One tap from your home screen or taskbar, full screen, with notifications.</p>
        <button className="btn-lime btn-sm mt-3" onClick={install}><Download size={15} /> Install</button>
      </div>
      <button className="absolute top-2 right-2 grid h-8 w-8 place-items-center rounded-full text-cream/60 hover:bg-white/10" aria-label="Hide" onClick={hide}>
        <X size={16} />
      </button>
    </div>
  );
}
