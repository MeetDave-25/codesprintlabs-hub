"use client";

import { cn } from "@/lib/utils";

/** Pill segmented control (horizontally scrollable on small screens). */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: React.ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("no-scrollbar flex max-w-full overflow-x-auto rounded-full border border-line-strong bg-paper p-1", className)}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          onClick={() => onChange(o.value)}
          className={cn(
            "min-h-8 shrink-0 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap transition",
            value === o.value ? "bg-ink text-cream" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
