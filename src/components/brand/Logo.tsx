import { cn } from "@/lib/utils";

/** CodeSprint Labs mark: black rounded square with the lime code glyph. */
export function LogoMark({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px]",
        inverted ? "bg-lime text-ink" : "bg-ink text-lime",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
        <path d="M9 7l-5 5 5 5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M13 8h7M13 12h5M13 16h3" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function Logo({ dark = false, sub = true }: { dark?: boolean; sub?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark inverted={dark} />
      <span className="flex flex-col leading-none">
        <span className={cn("text-[16px] font-bold tracking-[-0.01em]", dark ? "text-cream" : "text-ink")}>
          CodeSprint Labs
        </span>
        {sub && (
          <span className={cn("mt-0.5 text-[11px] font-medium", dark ? "text-cream/55" : "text-muted")}>Intern Hub</span>
        )}
      </span>
    </span>
  );
}
