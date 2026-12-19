import Link from "next/link";
import { Logo } from "@/components/Logo";

const features = [
  { icon: "📋", title: "Daily reports", text: "Log hours worked, tasks completed, in progress and removed — in under a minute." },
  { icon: "💬", title: "Team channels", text: "Slack-style real-time channels and direct messages with mentors and your batch." },
  { icon: "🗂️", title: "Task board", text: "See what's assigned to you and move tasks from To do to Done." },
  { icon: "📊", title: "Mentor dashboard", text: "Mentors track hours, spot missing reports and leave feedback." },
];

export default function Home() {
  return (
    <main className="min-h-full bg-gradient-to-b from-brand-50 to-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex gap-2">
          <Link href="/login" className="btn-ghost">Log in</Link>
          <Link href="/signup" className="btn-primary">Join as intern</Link>
        </nav>
      </header>

      <section className="mx-auto max-w-6xl px-6 pb-16 pt-14 text-center">
        <p className="mx-auto mb-4 inline-block rounded-full bg-brand-100 px-3 py-1 text-xs font-semibold text-brand-700">
          For CodeSprintLabs interns &amp; mentors
        </p>
        <h1 className="mx-auto max-w-3xl text-4xl font-extrabold tracking-tight text-zinc-900 sm:text-5xl">
          Your internship workspace — reports, tasks and chat in one place
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-zinc-600">
          Submit your daily report, track your working hours and stay in touch with your mentor and batch.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/signup" className="btn-primary px-6 py-3 text-base">Create account</Link>
          <Link href="/login" className="btn-ghost px-6 py-3 text-base">I already have one</Link>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-4 px-6 pb-24 sm:grid-cols-2 lg:grid-cols-4">
        {features.map((f) => (
          <div key={f.title} className="card p-5">
            <div className="text-2xl">{f.icon}</div>
            <h3 className="mt-3 font-semibold text-zinc-900">{f.title}</h3>
            <p className="mt-1 text-sm text-zinc-600">{f.text}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
