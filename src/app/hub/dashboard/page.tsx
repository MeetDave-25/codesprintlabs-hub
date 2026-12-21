"use client";

import { Download, Mail, OctagonAlert, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { usePeople } from "@/components/hub/usePeople";
import { PulseHeatmap } from "@/components/reports/Pulse";
import { ReportCard } from "@/components/reports/ReportCard";
import { Avatar, EmptyState, PageHeader, Segmented, Spinner } from "@/components/ui";
import { api, cached } from "@/lib/api-client";
import { inviteMailto, isLive, type Person } from "@/lib/people";
import type { DailyReport, Profile } from "@/lib/types";
import { addDays, cn, formatDate, localDate } from "@/lib/utils";

const RANGES = [
  { value: 1, label: "Today" },
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

interface InternRow {
  profile: Profile;
  /** Approved on the website but never signed in to the hub (no reports possible yet). */
  notJoined?: Person;
  count: number;
  hours: number;
  avg: number;
  last: string | null;
  today: boolean;
  blockers: number;
  completed: number;
  removed: number;
  /** Focus-sprint hours in the period (to compare with reported hours). */
  tracked: number;
}

function csvCell(v: string | number) {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function DashboardPage() {
  const { isStaff, profiles, profileMap, live } = useHub();
  const { people } = usePeople();
  const router = useRouter();
  const [days, setDays] = useState(7);
  const today = localDate();
  const from = addDays(today, -(days - 1));
  const pulseFrom = addDays(today, -13);
  const [reports, setReports] = useState<DailyReport[] | null>(
    () => cached<{ reports: DailyReport[] }>(`/api/reports?from=${from}&to=${today}`)?.reports ?? null,
  );
  const [pulse, setPulse] = useState<DailyReport[]>(
    () => cached<{ reports: DailyReport[] }>(`/api/reports?from=${pulseFrom}&to=${today}`)?.reports ?? [],
  );
  const [tracked, setTracked] = useState<Map<string, number>>(new Map());

  // Moods for the pulse heatmap (always the last 2 weeks, whatever range is picked).
  useEffect(() => {
    if (!isStaff) return;
    let cancelled = false;
    api<{ reports: DailyReport[] }>(`/api/reports?from=${pulseFrom}&to=${today}`).then((r) => !cancelled && setPulse(r.reports)).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pulseFrom, today, isStaff, live.reports]);

  // Focus time per intern in the range.
  useEffect(() => {
    if (!isStaff) return;
    let cancelled = false;
    api<{ days: { user_id: string; minutes: number }[] }>(`/api/sprints/stats?from=${from}&to=${today}`)
      .then((r) => {
        if (cancelled) return;
        const m = new Map<string, number>();
        r.days.forEach((d) => m.set(d.user_id, (m.get(d.user_id) ?? 0) + d.minutes / 60));
        setTracked(m);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [from, today, isStaff, live.sprints]);

  useEffect(() => {
    if (!isStaff) return;
    let cancelled = false;
    api<{ reports: DailyReport[] }>(`/api/reports?from=${from}&to=${today}`).then((r) => !cancelled && setReports(r.reports));
    return () => {
      cancelled = true;
    };
  }, [from, today, isStaff, live.reports]);

  if (!isStaff) return <div className="p-8 text-sm text-muted">This page is for mentors and admins.</div>;
  if (!reports) return <Spinner />;

  const interns = profiles.filter((p) => p.status === "approved" && p.role === "intern");
  const rows: InternRow[] = interns
    .map((p) => {
      const mine = reports.filter((r) => r.user_id === p.id);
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
        tracked: tracked.get(p.id) ?? 0,
      };
    })
    .sort((a, b) => Number(a.today) - Number(b.today) || b.hours - a.hours);
  // Approved interns who never opened the hub still count as "missing" (listed last).
  const notJoined: InternRow[] = (people ?? [])
    .filter((p) => p.access === "not_joined")
    .map((p) => ({
      profile: { id: p.key, full_name: p.name, email: p.email, role: "intern", status: "pending",
        title: p.enrollments.filter(isLive).map((e) => e.internship).join(", "), avatar_color: "#2a2a2a", created_at: "" },
      notJoined: p, count: 0, hours: 0, avg: 0, last: null, today: false, blockers: 0, completed: 0, removed: 0, tracked: 0,
    }));
  const allRows = [...rows, ...notJoined];
  const internCount = allRows.length;

  const submittedToday = rows.filter((r) => r.today).length;
  const totalHours = reports.reduce((s, r) => s + r.hours, 0);
  const blockerCount = reports.filter((r) => r.blockers).length;
  const openIntern = (r: InternRow) => !r.notJoined && router.push(`/hub/interns/${r.profile.id}`);
  const hubUrl = typeof window === "undefined" ? "" : window.location.origin;

  function exportCsv() {
    const header = ["Date", "Name", "Email", "Hours", "Mood", "Confidence", "Completed", "In progress", "Removed", "Blockers", "Notes"];
    const lines = (reports ?? []).map((r) => {
      const p = profileMap.get(r.user_id);
      return [r.report_date, p?.full_name ?? "", p?.email ?? "", r.hours, r.mood ?? "", r.confidence ?? "", r.completed.join("; "),
        r.in_progress.join("; "), r.removed.join("; "), r.blockers, r.notes].map(csvCell).join(",");
    });
    const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `codesprintlabs-reports-${from}-to-${today}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const status = (r: InternRow) =>
    r.notJoined ? (
      <span className="pill shrink-0 border border-line-strong whitespace-nowrap text-muted">Not joined</span>
    ) : r.today ? (
      <span className="pill shrink-0 bg-lime text-ink">Submitted</span>
    ) : (
      <span className="pill shrink-0 bg-amber-100 text-amber-900">Missing</span>
    );
  const invite = (r: InternRow) =>
    r.notJoined && (
      <a href={inviteMailto(r.notJoined, hubUrl)} onClick={(e) => e.stopPropagation()} className="btn-outline btn-sm whitespace-nowrap" title="Email them the hub link">
        <Mail size={14} /> Invite
      </a>
    );

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        eyebrow="Mentor dashboard"
        title={<>The lab, <em>live.</em></>}
        subtitle={`${formatDate(from)} – ${formatDate(today)}`}
        actions={
          <>
            <Segmented options={RANGES} value={days} onChange={setDays} />
            <button className="btn-outline btn-sm min-h-10" onClick={exportCsv} disabled={!reports.length}>
              <Download size={15} /> CSV
            </button>
          </>
        }
      />

      <div className="space-y-6 px-4 pb-8 sm:px-8">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="card-dark col-span-2 p-5 lg:col-span-1">
            <p className="text-xs font-semibold text-cream/50 uppercase">Reported today</p>
            <p className="mt-2 text-4xl font-bold tracking-tight">
              <span className="text-lime">{submittedToday}</span>
              <span className="text-cream/40"> / {internCount}</span>
            </p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-lime" style={{ width: `${internCount ? (submittedToday / internCount) * 100 : 0}%` }} />
            </div>
          </div>
          <Stat label="Interns" value={internCount} sub={notJoined.length ? `${notJoined.length} not joined the hub yet` : `${interns.length} in the hub`} alert={notJoined.length > 0} />
          <Stat label="Hours logged" value={totalHours.toFixed(1)} sub={`${reports.length} reports`} />
          <div className="col-span-2 lg:col-span-1"><Stat label="With blockers" value={blockerCount} alert={blockerCount > 0} /></div>
        </div>

        <PulseHeatmap reports={pulse} interns={interns} today={today} />

        <section>
          <h2 className="eyebrow mb-3">Interns · tap one to see all their reports</h2>
          {allRows.length === 0 ? (
            <EmptyState icon={<Users size={22} />} title="No approved interns yet" text="Approve internships on codesprintlabs.com and they appear here." />
          ) : (
            <>
              {/* Mobile / tablet cards */}
              <div className="grid gap-2 sm:grid-cols-2 lg:hidden">
                {allRows.map((r) => (
                  <div key={r.profile.id} role={r.notJoined ? undefined : "button"} onClick={() => openIntern(r)}
                    className={cn("card flex min-w-0 items-center gap-3 p-4 text-left transition", r.notJoined ? "opacity-80" : "cursor-pointer hover:border-ink")}>
                    <Avatar profile={r.profile} size={42} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 font-semibold">
                        <span className="truncate">{r.profile.full_name}</span>
                        {r.blockers > 0 && <OctagonAlert size={15} className="shrink-0 text-orange-500" />}
                      </span>
                      <span className="block truncate text-sm text-muted">
                        {r.notJoined
                          ? r.profile.title || r.profile.email
                          : `${r.hours.toFixed(1)} h${r.tracked ? ` (${r.tracked.toFixed(1)} tracked)` : ""} · ${r.count} reports · ${r.completed} done`}
                      </span>
                    </span>
                    {r.notJoined ? invite(r) : status(r)}
                  </div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="card hidden overflow-x-auto lg:block">
                <table className="w-full min-w-[840px] text-sm">
                  <thead className="border-b border-line text-left text-xs text-muted uppercase">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Intern</th>
                      <th className="px-4 py-3 font-semibold">Today</th>
                      <th className="px-4 py-3 text-right font-semibold">Reports</th>
                      <th className="px-4 py-3 text-right font-semibold">Hours</th>
                      <th className="px-4 py-3 text-right font-semibold" title="Hours tracked with focus sprints">Tracked</th>
                      <th className="px-4 py-3 text-right font-semibold">Avg / day</th>
                      <th className="px-4 py-3 text-right font-semibold">Done</th>
                      <th className="px-4 py-3 text-right font-semibold">Removed</th>
                      <th className="px-5 py-3 font-semibold">Last report</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {allRows.map((r) => (
                      <tr key={r.profile.id} onClick={() => openIntern(r)}
                        className={cn("transition", r.notJoined ? "text-muted" : "cursor-pointer hover:bg-cream-2/60")}>
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <Avatar profile={r.profile} size={32} />
                            <div className="min-w-0 max-w-[300px]">
                              <div className="flex items-center gap-1.5 font-medium text-ink">
                                {r.profile.full_name}
                                {r.blockers > 0 && <OctagonAlert size={14} className="text-orange-500" />}
                              </div>
                              <div className="truncate text-xs text-muted">{r.profile.title || r.profile.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">{status(r)}</td>
                        {r.notJoined ? (
                          <td colSpan={7} className="px-5 py-3 text-right">{invite(r)}</td>
                        ) : (
                          <>
                            <td className="px-4 py-3 text-right">{r.count}</td>
                            <td className="px-4 py-3 text-right font-semibold">{r.hours.toFixed(1)}</td>
                            <td className="px-4 py-3 text-right" title={r.tracked ? `${Math.round((r.tracked / Math.max(r.hours, 0.01)) * 100)}% of reported hours tracked` : "No sprints"}>
                              {r.tracked ? (
                                <span className={cn("font-medium", r.hours > 0 && r.tracked / r.hours < 0.5 ? "text-muted" : "text-ink")}>{r.tracked.toFixed(1)}</span>
                              ) : (
                                <span className="text-faint">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">{r.avg.toFixed(1)}</td>
                            <td className="px-4 py-3 text-right">{r.completed}</td>
                            <td className="px-4 py-3 text-right text-muted">{r.removed}</td>
                            <td className="px-5 py-3 whitespace-nowrap text-muted">{r.last ? formatDate(r.last) : "—"}</td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        <section>
          <h2 className="eyebrow mb-3">All reports ({reports.length})</h2>
          {reports.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-line-strong py-12 text-center text-sm text-muted">No reports in this period.</p>
          ) : (
            <div className="grid gap-3 xl:grid-cols-2">
              {reports.map((r) => <ReportCard key={r.id} report={r} showAuthor />)}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value, sub, alert }: { label: string; value: string | number; sub?: string; alert?: boolean }) {
  return (
    <div className="card p-5">
      <p className="eyebrow">{label}</p>
      <p className={cn("mt-2 text-3xl font-bold tracking-tight", alert && "text-orange-600")}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );
}
