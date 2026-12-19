"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useHub } from "@/components/HubContext";
import { Spinner } from "@/components/ui";
import { api } from "@/lib/client-api";
import type { DailyReport, Task } from "@/lib/types";
import { addDays, formatDate, localDate } from "@/lib/utils";

export default function HomePage() {
  const { me, isStaff, profiles, channels } = useHub();
  const [reports, setReports] = useState<DailyReport[] | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const today = localDate();

  useEffect(() => {
    api<{ reports: DailyReport[] }>(`/api/reports?user=${me.id}&from=${addDays(today, -6)}`).then((r) => setReports(r.reports));
    api<{ tasks: Task[] }>("/api/tasks").then((r) => setTasks(r.tasks.filter((t) => t.assignee_id === me.id)));
  }, [me.id, today]);

  if (!reports || !tasks) return <Spinner />;

  const todayReport = reports.find((r) => r.report_date === today);
  const weekHours = reports.reduce((s, r) => s + r.hours, 0);
  const open = tasks.filter((t) => t.status === "todo" || t.status === "in_progress");
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const general = channels.find((c) => c.name === "general");
  const pending = profiles.filter((p) => p.status === "pending").length;

  // Last 7 days strip
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-zinc-900">{greet}, {me.full_name.split(" ")[0]} 👋</h1>
        <p className="text-sm text-zinc-500">{formatDate(today)}</p>
      </div>

      {isStaff && pending > 0 && (
        <Link href="/hub/members" className="block rounded-xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900 hover:bg-amber-100">
          👥 <b>{pending}</b> new {pending === 1 ? "person is" : "people are"} waiting for approval →
        </Link>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <div className={`card p-5 ${todayReport ? "" : "border-brand-300 bg-brand-50"}`}>
          <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Today&apos;s report</div>
          {todayReport ? (
            <>
              <div className="mt-1 text-2xl font-bold text-emerald-600">Submitted ✔</div>
              <div className="text-sm text-zinc-500">{todayReport.hours} h · {todayReport.completed.length} tasks completed</div>
              <Link href="/hub/reports" className="mt-3 inline-block text-sm font-semibold text-brand-600 hover:underline">Edit report →</Link>
            </>
          ) : (
            <>
              <div className="mt-1 text-2xl font-bold text-zinc-900">Not submitted yet</div>
              <Link href="/hub/reports" className="btn-primary mt-3">Submit today&apos;s report</Link>
            </>
          )}
        </div>
        <div className="card p-5">
          <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Hours this week</div>
          <div className="mt-1 text-3xl font-bold text-zinc-900">{weekHours.toFixed(1)}</div>
          <div className="mt-3 flex items-end gap-1.5" aria-label="Hours per day, last 7 days">
            {week.map((d) => {
              const h = reports.find((r) => r.report_date === d)?.hours ?? 0;
              return (
                <div key={d} className="flex flex-1 flex-col items-center gap-1" title={`${formatDate(d)}: ${h} h`}>
                  <div className="w-full rounded-sm bg-brand-500" style={{ height: `${Math.max(3, (h / 10) * 48)}px`, opacity: h ? 1 : 0.15 }} />
                  <span className="text-[10px] text-zinc-400">{new Date(d + "T00:00").toLocaleDateString(undefined, { weekday: "narrow" })}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="card p-5">
          <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Open tasks</div>
          <div className="mt-1 text-3xl font-bold text-zinc-900">{open.length}</div>
          <div className="text-sm text-zinc-500">
            {tasks.filter((t) => t.status === "in_progress").length} in progress · {tasks.filter((t) => t.status === "done").length} done
          </div>
          <Link href="/hub/tasks" className="mt-3 inline-block text-sm font-semibold text-brand-600 hover:underline">Open task board →</Link>
        </div>
      </div>

      <section className="card p-5">
        <h2 className="mb-3 font-semibold text-zinc-900">Your open tasks</h2>
        {open.length === 0 ? (
          <p className="text-sm text-zinc-500">Nothing assigned right now. 🎉</p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {open.slice(0, 8).map((t) => (
              <li key={t.id} className="flex items-center justify-between py-2 text-sm">
                <span>{t.status === "in_progress" ? "🔄" : "📝"} {t.title}</span>
                {t.due_date && <span className={t.due_date < today ? "text-red-600" : "text-zinc-400"}>📅 {formatDate(t.due_date)}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {general && (
        <Link href={`/hub/c/${general.id}`} className="card block p-5 hover:border-brand-500">
          <div className="font-semibold text-zinc-900"># general</div>
          <p className="text-sm text-zinc-500">Jump into the team chat →</p>
        </Link>
      )}
    </div>
  );
}
