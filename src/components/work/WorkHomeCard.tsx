"use client";

import { ArrowUpRight, Briefcase } from "lucide-react";
import Link from "next/link";
import { SharePrompt } from "./SharePrompt";
import { useWork } from "./useWork";

/** Home: my internship at a glance, and the question about a fresh submission. */
export function WorkHomeCard() {
  const { work, now, answer } = useWork();
  if (!work?.internships.length) return null;
  const done = work.tasks.filter((t) => t.status === "approved").length;
  const review = work.tasks.filter((t) => t.status === "pending").length;
  const fix = work.tasks.filter((t) => t.status === "rejected").length;
  const pct = work.tasks.length ? (done / work.tasks.length) * 100 : 0;

  return (
    <>
      <SharePrompt tasks={work.tasks} now={now} answer={answer} />
      <Link href="/hub/work" className="card flex items-center gap-4 p-4 transition active:scale-[0.99] sm:p-5">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-lime"><Briefcase size={20} /></span>
        <span className="min-w-0 flex-1">
          <span className="eyebrow block">My internship</span>
          <span className="mt-0.5 block truncate font-bold tracking-tight">{work.internships.map((i) => i.title).join(", ")}</span>
          {work.teams.length > 0 && <span className="block truncate text-sm text-muted">Team: {work.teams.map((t) => t.title).join(", ")}</span>}
          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-cream-2"><span className="block h-full rounded-full bg-ink" style={{ width: `${pct}%` }} /></span>
          <span className="mt-1 block text-[13px] text-muted">
            {done} of {work.tasks.length} tasks completed{review ? ` · ${review} under review` : ""}{fix ? ` · ${fix} need changes` : ""}
          </span>
        </span>
        <ArrowUpRight size={18} className="shrink-0 text-muted" />
      </Link>
    </>
  );
}
