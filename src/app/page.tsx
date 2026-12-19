import { ArrowUpRight, Check, ClipboardList, Flame, KanbanSquare, LayoutDashboard, MessagesSquare } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { SITE } from "@/lib/site";

const features = [
  { icon: ClipboardList, title: "Daily reports", text: "Hours worked, tasks completed, in progress and removed — logged in under a minute." },
  { icon: MessagesSquare, title: "Team chat", text: "Channels for your batch and direct messages with your mentor." },
  { icon: KanbanSquare, title: "Task board", text: "See what's assigned to you and move it from To do to Done." },
  { icon: LayoutDashboard, title: "Mentor view", text: "Mentors track hours, spot missing reports and leave feedback." },
];

export default function Home() {
  return (
    <main className="dot-grid min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-cream/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Logo />
          <nav className="flex items-center gap-1 sm:gap-2">
            <Link href="/login" className="btn-ghost btn-sm">Sign in</Link>
            <a href={SITE.register} className="btn-lime btn-sm">Get started</a>
          </nav>
        </div>
      </header>

      <section className="relative mx-auto max-w-6xl overflow-hidden px-5 pt-14 pb-16 sm:pt-24 lg:grid lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-12">
        <div className="lime-glow pointer-events-none absolute top-24 -right-24 h-[420px] w-[420px] opacity-70 lg:right-10" />
        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-paper/70 py-1 pr-3 pl-1 text-[13px]">
            <span className="pill bg-lime text-ink">Intern Hub</span> Reports · Tasks · Chat
          </span>
          <h1 className="mt-6 text-[44px] leading-[0.98] font-bold tracking-[-0.045em] sm:text-[64px]">
            Your internship,
            <br />
            shipped <span className="highlight">daily.</span>
          </h1>
          <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-muted">
            The workspace for <b className="font-medium text-ink">CodeSprint Labs</b> interns. Log your working hours, report what you
            completed, track tasks and talk to your mentor — all in one place.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/login" className="btn-primary h-12 pr-2 pl-6">
              Sign in with CodeSprint Labs
              <span className="grid h-8 w-8 place-items-center rounded-full bg-lime text-ink"><ArrowUpRight size={17} /></span>
            </Link>
            <a href={SITE.internships} className="btn-outline h-12">Apply for an internship</a>
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-muted">
            {["Same login as codesprintlabs.com", "Daily hour tracking", "Works on your phone"].map((t) => (
              <li key={t} className="inline-flex items-center gap-1.5">
                <span className="grid h-4 w-4 place-items-center rounded-full bg-lime"><Check size={10} strokeWidth={3.5} /></span>
                {t}
              </li>
            ))}
          </ul>
        </div>

        {/* Product preview */}
        <div className="relative mt-14 lg:mt-0">
          <div className="card-dark p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <span className="text-sm text-cream/60">Today&apos;s report</span>
              <span className="pill bg-lime text-ink">6.5 h</span>
            </div>
            <ul className="mt-4 space-y-2.5 text-[15px]">
              {["Built login page UI", "Fixed navbar on mobile", "Wrote API tests"].map((t) => (
                <li key={t} className="flex items-center gap-3">
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-lime text-ink"><Check size={12} strokeWidth={3.5} /></span>
                  {t}
                </li>
              ))}
              <li className="flex items-center gap-3 text-cream/40 line-through">
                <span className="h-5 w-5 rounded-full border border-cream/30" /> Dark mode (moved)
              </li>
            </ul>
            <div className="mt-5 flex gap-1.5">
              {[4, 6, 7, 5, 8, 6.5, 0].map((h, i) => (
                <div key={i} className="flex flex-1 flex-col justify-end" style={{ height: 56 }}>
                  <div className="rounded-md bg-lime" style={{ height: `${Math.max(6, (h / 8) * 56)}px`, opacity: h ? 1 : 0.2 }} />
                </div>
              ))}
            </div>
          </div>
          <div className="absolute -top-5 -left-3 inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-cream shadow-xl sm:-left-6">
            <Flame size={16} className="text-orange-400" /> 12-day streak
          </div>
          <div className="absolute -right-2 -bottom-5 rounded-2xl bg-lime px-4 py-2.5 text-sm font-semibold shadow-[0_10px_40px_-10px_rgba(198,255,46,.8)]">
            Mentor: &ldquo;Great work!&rdquo; 🎉
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-20">
        <p className="eyebrow">The workspace</p>
        <h2 className="mt-2 max-w-2xl text-3xl font-bold tracking-[-0.035em] sm:text-[40px] sm:leading-[1.05]">
          Everything an internship needs, <span className="serif-accent">in one place.</span>
        </h2>
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <div key={f.title} className="card p-6">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-lime"><f.icon size={20} /></span>
              <h3 className="mt-5 font-semibold">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <Logo sub={false} />
          <span>
            Part of <a href="https://www.codesprintlabs.com" className="font-medium text-ink hover:underline">codesprintlabs.com</a>
          </span>
        </div>
      </footer>
    </main>
  );
}
