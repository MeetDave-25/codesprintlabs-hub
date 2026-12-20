import { cn } from "@/lib/utils";

export function Spinner({ label = "Loading…", className }: { label?: string; className?: string }) {
  return (
    <div className={cn("grid min-h-48 flex-1 place-items-center text-sm text-muted", className)}>
      <span className="inline-flex items-center gap-2.5">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-line-strong border-t-ink" />
        {label}
      </span>
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: React.ReactNode; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-10 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-lime text-ink">{icon}</span>
      <p className="mt-4 font-semibold">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Alert({ tone, children, className }: { tone: "ok" | "error" | "warn"; children: React.ReactNode; className?: string }) {
  const styles = {
    ok: "bg-lime-soft text-ink border-lime",
    error: "bg-red-50 text-red-800 border-red-200",
    warn: "bg-amber-50 text-amber-900 border-amber-200",
  }[tone];
  return <p className={cn("rounded-2xl border px-4 py-3 text-sm", styles, className)}>{children}</p>;
}
