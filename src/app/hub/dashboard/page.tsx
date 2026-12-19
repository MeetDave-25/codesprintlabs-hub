"use client";

import { useEffect, useState } from "react";
import { useHub } from "@/components/HubContext";
import { ReportCard } from "@/components/ReportCard";
import { Avatar, PageHeader, Spinner } from "@/components/ui";
import { api } from "@/lib/client-api";
import type { DailyReport } from "@/lib/types";
import { addDays, cn, formatDate, localDate } from "@/lib/utils";

const RANGES = [
  { label: "Today", days: 1 },
  { label: "7 days", days: 7 },
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
];

function csvCell(v: string | number) {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function DashboardPage() {
  const { isStaff, profiles, profileMap } = useHub();
  const [days, setDays] = useState(7);
  const [reports, setReports] = useState<DailyReport[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const today = localDate();
  const from = addDays(today, -(days - 1));

  useEffect(() => {
    if (!isStaff) return;
    let cancelled = false;
    api<{ reports: DailyReport[] }>(`/api/reports?from=${from}&to=${today}`).then((r) => {
      if (!cancelled) setReports(r.reports);
    });
    return () => {
      cancelled = true;
    };
  }, [from, today, isStaff]);

  const interns = profiles.filter((p) => p.status === "approved" && p.role === "intern");

  const list = reports ?? [];
  const rows = interns
      .map((p) => {
        const mine = list.filter((r) => r.user_id === p.id);
        const hours = mine.reduce((s, r) => s + r.hours, 0);
        return {
          profile: p,
          count: mine.length,
          hours,
          avg: mine.length ? hours / mine.length : 0,
          last: mine[0]?.report_date ?? null,
          today: mine.some((r) => r.report_date === today),
          blockers: mine.filter((r) => r.blockers).length,
          completed: mine.reduce((s, r) => s + r.completed.length, 0),
          removed: mine.reduce((s, r) => s + r.removed.length, 0),
        };
      })
      .sort((a, b) => Number(a.today) - Number(b.today) || b.hours - a.hours);

  if (!isStaff) return <div className="p-8 text-sm text-zinc-500">This page is for mentors and admins.</div>;
  if (!reports) return <Spinner />;

  const submittedToday = rows.filter((r) => r.today).length;
  const totalHours = reports.reduce((s, r) => s + r.hours, 0);
  const blockers = reports.filter((r) => r.blockers);
  const feed = selected ? reports.filter((r) => r.user_id === selected) : reports;

  function exportCsv() {
    const header = ["Date", "Name", "Email", "Hours", "Completed", "In progress", "Removed", "Blockers", "Notes"];
    const lines = (reports ?? []).map((r) => {
      const p = profileMap.get(r.user_id);
      return [r.report_date, p?.full_name ?? "", p?.email ?? "", r.hours, r.completed.join("; "),
        r.in_progress.join("; "), r.removed.join("; "), r.blockers, r.notes].map(csvCell).join(",");
    });
    const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `codesprintlabs-reports-${from}-to-${today}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div>
      <PageHeader title="Mentor dashboard" subtitle={`${formatDate(from)} – ${formatDate(today)}`}>
        <div className="flex rounded-lg border border-zinc-300 p-0.5">
          {RANGES.map((r) => (
            <button key={r.days} onClick={() => setDays(r.days)}
              className={cn("rounded-md px-3 py-1 text-sm font-medium", days === r.days ? "bg-brand-600 text-white" : "text-zinc-600 hover:bg-zinc-100")}>
              {r.label}
            </button>
          ))}
        </div>
        <button className="btn-ghost" onClick={exportCsv} disabled={!reports.length}>⬇ Export CSV</button>
      </PageHeader>

      <div className="space-y-6 p-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Active interns" value={interns.length} />
          <Stat label="Reported today" value={`${submittedToday} / ${interns.length}`}
            tone={submittedToday < interns.length ? "text-amber-600" : "text-emerald-600"} />
          <Stat label="Hours logged" value={totalHours.toFixed(1)} sub={`${reports.length} reports`} />
          <Stat label="Reports with blockers" value={blockers.length} tone={blockers.length ? "text-red-600" : undefined} />
        </div>

        <section className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-left text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                <th className="px-4 py-3">Intern</th>
                <th className="px-4 py-3">Today</th>
                <th className="px-4 py-3 text-right">Reports</th>
                <th className="px-4 py-3 text-right">Hours</th>
                <th className="px-4 py-3 text-right">Avg / day</th>
                <th className="px-4 py-3 text-right">Done</th>
                <th className="px-4 py-3 text-right">Removed</th>
                <th className="px-4 py-3">Last report</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {rows.map((r) => (
                <tr key={r.profile.id} onClick={() => setSelected(selected === r.profile.id ? null : r.profile.id)}
                  className={cn("cursor-pointer hover:bg-zinc-50", selected === r.profile.id && "bg-brand-50")}>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <Avatar profile={r.profile} size={28} />
                      <div>
                        <div className="font-medium text-zinc-900">{r.profile.full_name}</div>
                        <div className="text-xs text-zinc-500">{r.profile.title || r.profile.email}</div>
                      </div>
                      {r.blockers > 0 && <span title="Has blockers">⛔</span>}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    {r.today
                      ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">Submitted</span>
                      : <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Missing</span>}
                  </td>
                  <td className="px-4 py-2.5 text-right">{r.count}</td>
                  <td className="px-4 py-2.5 text-right font-semibold">{r.hours.toFixed(1)}</td>
                  <td className="px-4 py-2.5 text-right">{r.avg.toFixed(1)}</td>
                  <td className="px-4 py-2.5 text-right text-emerald-700">{r.completed}</td>
                  <td className="px-4 py-2.5 text-right text-zinc-500">{r.removed}</td>
                  <td className="px-4 py-2.5 text-zinc-600">{r.last ? formatDate(r.last) : "—"}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-zinc-400">No approved interns yet.</td></tr>
              )}
            </tbody>
          </table>
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wide text-zinc-500">
              {selected ? `Reports by ${profileMap.get(selected)?.full_name}` : "All reports"} ({feed.length})
            </h2>
            {selected && <button className="text-sm text-brand-600 hover:underline" onClick={() => setSelected(null)}>Show everyone</button>}
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            {feed.map((r) => <ReportCard key={r.id} report={r} showAuthor />)}
          </div>
          {feed.length === 0 && <div className="card p-8 text-center text-sm text-zinc-500">No reports in this period.</div>}
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string | number; sub?: string; tone?: string }) {
  return (
    <div className="card p-5">
      <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{label}</div>
      <div className={cn("mt-1 text-3xl font-bold text-zinc-900", tone)}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-zinc-400">{sub}</div>}
    </div>
  );
}
