import { Check, Flame } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";

/**
 * Auth layout: full-screen form on mobile; split screen with a dark brand
 * panel from lg up.
 */
export function AuthCard({ title, subtitle, children }: { title: React.ReactNode; subtitle: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh">
      <section className="dot-grid flex flex-1 flex-col px-5 py-6 sm:px-10">
        <Link href="/" className="self-start">
          <Logo />
        </Link>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">
            <h1 className="text-[34px] leading-[1.05] font-bold tracking-[-0.04em] [&_em]:highlight">{title}</h1>
            <p className="mt-3 text-[15px] text-muted">{subtitle}</p>
            <div className="mt-8">{children}</div>
          </div>
        </div>
      </section>

      <aside className="relative hidden w-[44%] max-w-[640px] overflow-hidden bg-ink p-12 text-cream lg:flex lg:flex-col lg:justify-end">
        <div className="lime-glow absolute -top-40 -right-40 h-[520px] w-[520px] opacity-60" />
        <div className="relative space-y-3">
          <div className="inline-flex items-center gap-3 rounded-2xl bg-lime px-4 py-3 text-ink shadow-[0_10px_40px_-10px_rgba(198,255,46,.6)]">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-ink text-lime"><Check size={17} strokeWidth={3} /></span>
            <span>
              <span className="block text-sm font-semibold">Report submitted</span>
              <span className="block text-xs opacity-70">6.5 h · 4 tasks done</span>
            </span>
          </div>
          <div className="ml-10 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold">
            <Flame size={16} className="text-orange-400" /> 12-day streak
          </div>
        </div>
        <p className="relative mt-12 text-[44px] leading-[1.02] font-bold tracking-[-0.04em]">
          Show up. Ship.
          <br />
          <span className="serif-accent text-lime">Report daily.</span>
        </p>
        <p className="relative mt-4 max-w-md text-cream/60">
          The workspace for CodeSprint Labs interns — log your hours, track tasks and talk to your mentor in one place.
        </p>
      </aside>
    </main>
  );
}
