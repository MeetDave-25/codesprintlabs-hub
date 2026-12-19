"use client";

import { useEffect } from "react";
import type { Profile } from "@/lib/types";
import { cn, initials } from "@/lib/utils";

export function Avatar({ profile, size = 36, className }: { profile?: Pick<Profile, "full_name" | "avatar_color"> | null; size?: number; className?: string }) {
  const bot = !profile;
  return (
    <span
      className={cn("inline-grid shrink-0 place-items-center rounded-lg font-semibold text-white", className)}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        background: bot ? "#334155" : profile.avatar_color,
      }}
      aria-hidden
    >
      {bot ? "🤖" : initials(profile.full_name)}
    </span>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal
        aria-label={title}
        className={cn("card max-h-[90vh] w-full overflow-y-auto p-6 shadow-xl", wide ? "max-w-2xl" : "max-w-md")}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-zinc-900">{title}</h2>
          <button onClick={onClose} className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700" aria-label="Close">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function RoleBadge({ role }: { role: Profile["role"] }) {
  const styles = {
    admin: "bg-red-100 text-red-700",
    mentor: "bg-amber-100 text-amber-800",
    intern: "bg-brand-100 text-brand-700",
  } as const;
  return <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-bold uppercase", styles[role])}>{role}</span>;
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 px-6 py-5">
      <div>
        <h1 className="text-xl font-bold text-zinc-900">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-zinc-500">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="grid h-full min-h-40 place-items-center text-sm text-zinc-400">
      <span className="inline-flex items-center gap-2">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-brand-600" />
        {label}
      </span>
    </div>
  );
}
