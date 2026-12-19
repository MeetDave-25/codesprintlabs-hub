export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 font-mono text-sm font-bold text-white">
        {"</>"}
      </span>
      <span className={`text-base font-bold tracking-tight ${dark ? "text-white" : "text-zinc-900"}`}>
        CodeSprint<span className="text-brand-500">Labs</span> Hub
      </span>
    </span>
  );
}
