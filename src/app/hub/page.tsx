"use client";

import { ArrowRight, ArrowUpRight, Check, Flame, Hash, KanbanSquare, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { PriorityBadge, Spinner, STATUS_META } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { DailyReport, Task } from "@/lib/types";
import { addDays, cn, formatDate, localDate } from "@/lib/utils";

/** Consecutive days with a report, counting back from today (or yesterday if today isn't in yet). */
function streak(reports: DailyReport[], today: string): number {
  const days = new Set(reports.map((r) => r.report_date));
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export default function HomePage() {
  const { me, isStaff, profiles, channels } = useHub();
  const [reports, setReports] = useState<DailyReport[] | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const today = localDate();

  useEffect(() => {
    api<{ reports: DailyReport[] }>(`/api/reports?user=${me.id}&from=${addDays(today, -60)}`).then((r) => setReports(r.reports));
    api<{ tasks: Task[] }>("/api/tasks").then((r) => setTasks(r.tasks.filter((t) => t.assignee_id === me.id)));
  }, [me.id, today]);

  if (!reports || !tasks) return <Spinner />;

  const todayReport = reports.find((r) => r.report_date === today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const weekHours = reports.filter((r) => r.report_date >= week[0]).reduce((s, r) => s + r.hours, 0);
  const open = tasks.filter((t) => t.status === "todo" || t.status === "in_progress");
  const doneCount = tasks.filter((t) => t.status === "done").length;
  const days = streak(reports, today);
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const pending = profiles.filter((p) => p.status === "pending").length;
  const popular = channels.filter((c) => !c.is_dm).slice(0, 4);
  const maxH = Math.max(8, ...week.map((d) => reports.find((r) => r.report_date === d)?.hours ?? 0));

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 pt-5 pb-8 sm:space-y-5 sm:px-8 sm:pt-8">
      <div>
        <p className="eyebrow">{formatDate(today)}</p>
        <h1 className="mt-1.5 text-[30px] leading-[1.05] font-bold tracking-[-0.04em] sm:text-[42px]">
          {greet}, <span className="serif-accent">{me.full_name.split(" ")[0]}.</span>
        </h1>
      </div>

      {isStaff && pending > 0 && (
        <Link href="/hub/members" className="flex items-center gap-3 rounded-3xl bg-ink p-4 text-cream transition hover:bg-ink-800">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-lime text-ink"><Users size={19} /></span>
          <span className="flex-1 text-sm">
            <b>{pending}</b> new {pending === 1 ? "person is" : "people are"} waiting for approval
          </span>
          <ArrowRight size={18} className="text-lime" />
        </Link>
      )}

      <div className="grid gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-3">
        {/* Today's report — the primary action */}
        <section className={cn("relative overflow-hidden rounded-[28px] p-6", todayReport ? "card" : "bg-lime")}>
          <p className={cn("eyebrow", !todayReport && "text-ink/60")}>Today&apos;s report</p>
          {todayReport ? (
            <>
              <p className="mt-3 flex items-center gap-2 text-2xl font-bold tracking-tight">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-lime"><Check size={16} strokeWidth={3} /></span>
                Submitted
              </p>
              <p className="mt-1 text-sm text-muted">
                {todayReport.hours} h · {todayReport.completed.length} completed · {todayReport.removed.length} removed
              </p>
              <Link href="/hub/reports" className="btn-outline btn-sm mt-5">Edit report</Link>
            </>
          ) : (
            <>
              <p className="mt-3 text-[26px] leading-tight font-bold tracking-[-0.03em]">
                What did you <span className="serif-accent">ship</span> today?
              </p>
              <Link href="/hub/reports" className="btn-primary mt-5 pr-2 pl-5">
                Submit report
                <span className="grid h-8 w-8 place-items-center rounded-full bg-lime text-ink"><ArrowUpRight size={17} /></span>
              </Link>
            </>
          )}
        </section>

        {/* Hours + streak */}
        <section className="card-dark p-6">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold tracking-wide text-cream/50 uppercase">Hours · last 7 days</p>
              <p className="mt-2 text-4xl font-bold tracking-tight">{weekHours.toFixed(1)}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold">
              <Flame size={15} className="text-orange-400" /> {days}-day streak
            </span>
          </div>
          <div className="mt-5 flex items-end gap-2" aria-label="Hours per day, last 7 days">
            {week.map((d) => {
              const h = reports.find((r) => r.report_date === d)?.hours ?? 0;
              return (
                <div key={d} className="flex flex-1 flex-col items-center gap-1.5" title={`${formatDate(d)}: ${h} h`}>
                  <div className="flex h-20 w-full items-end">
                    <div className={cn("w-full rounded-lg", d === today ? "bg-lime" : "bg-lime/70")}
                      style={{ height: `${Math.max(6, (h / maxH) * 80)}px`, opacity: h ? 1 : 0.15 }} />
                  </div>
                  <span className={cn("text-[11px]", d === today ? "font-semibold text-lime" : "text-cream/45")}>
                    {new Date(d + "T00:00").toLocaleDateString(undefined, { weekday: "narrow" })}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Tasks summary */}
        <section className="card p-6 md:col-span-2 xl:col-span-1">
          <div className="flex items-start justify-between">
            <div>
              <p className="eyebrow">Open tasks</p>
              <p className="mt-2 text-4xl font-bold tracking-tight">{open.length}</p>
            </div>
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-lime"><KanbanSquare size={20} /></span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-sm">
            {(["todo", "in_progress", "done"] as const).map((s) => (
              <div key={s} className="rounded-2xl bg-cream-2 px-2 py-3">
                <div className="text-lg font-bold">{s === "done" ? doneCount : tasks.filter((t) => t.status === s).length}</div>
                <div className="text-xs text-muted">{STATUS_META[s].label}</div>
              </div>
            ))}
          </div>
          <Link href="/hub/tasks" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold underline decoration-lime decoration-2 underline-offset-4">
            Open task board
          </Link>
        </section>
      </div>

      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-5 sm:p-6">
          <h2 className="text-lg font-bold tracking-tight">Your open tasks</h2>
          {open.length === 0 ? (
            <p className="mt-3 text-sm text-muted">Nothing assigned right now. 🎉</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {open.slice(0, 6).map((t) => (
                <li key={t.id} className="flex min-h-12 items-center gap-3 py-2">
                  <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", STATUS_META[t.status].dot)} />
                  <span className="min-w-0 flex-1 truncate text-[15px]">{t.title}</span>
                  {t.due_date && (
                    <span className={cn("hidden text-xs sm:inline", t.due_date < today ? "font-semibold text-red-600" : "text-muted")}>
                      {formatDate(t.due_date)}
                    </span>
                  )}
                  <PriorityBadge priority={t.priority} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5 sm:p-6">
          <h2 className="text-lg font-bold tracking-tight">Jump into chat</h2>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {popular.map((c) => (
              <Link key={c.id} href={`/hub/c/${c.id}`} className="flex min-h-12 items-center gap-2 rounded-2xl bg-cream-2 px-3 text-sm font-medium transition hover:bg-lime">
                <Hash size={15} className="text-muted" /> <span className="truncate">{c.name}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
