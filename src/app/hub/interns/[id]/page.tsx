"use client";

import { ArrowLeft, Mail, MessageSquare, OctagonAlert, Phone } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { usePeople } from "@/components/hub/usePeople";
import { ReportCard } from "@/components/reports/ReportCard";
import { KudosCard } from "@/components/team/Kudos";
import { LevelCard } from "@/components/team/Progress";
import { useGame, useKudos } from "@/components/team/useGame";
import { Avatar, PriorityBadge, Segmented, Spinner, STATUS_META } from "@/components/ui";
import { api, cached, load } from "@/lib/api-client";
import { ACCESS_META, ENROLLMENT_STATUS, isLive } from "@/lib/people";
import { BreakList, useBreaks } from "@/components/sprint/Breaks";
import { reportFlags, verifiedHours } from "@/lib/hours";
import type { DailyReport, Task } from "@/lib/types";
import { addDays, cn, formatDate, localDate } from "@/lib/utils";

const RANGES = [
  { value: 14, label: "14 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

/** Consecutive days with a report, counting back from today (or yesterday if today isn't in yet). */
function streak(dates: Set<string>, today: string) {
  let d = dates.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (dates.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** One intern at a glance: hours, reports, tasks and blockers. Mentors and admins. */
export default function InternPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { isStaff, isAdmin, me, profileMap, live } = useHub();
  const { people } = usePeople();
  const [days, setDays] = useState(30);
  const today = localDate();
  const from = addDays(today, -(days - 1));
  const [reports, setReports] = useState<DailyReport[] | null>(
    () => cached<{ reports: DailyReport[] }>(`/api/reports?user=${id}&from=${from}&to=${today}`)?.reports ?? null,
  );
  const [tasks, setTasks] = useState<Task[] | null>(
    () => cached<{ tasks: Task[] }>("/api/tasks")?.tasks.filter((t) => t.assignee_id === id) ?? null,
  );
  const profile = profileMap.get(id);
  const person = people?.find((p) => p.key === id);
  const game = useGame();
  const kudos = useKudos(id);
  const breaks = useBreaks({ from, to: today, user: id });
  const [tracked, setTracked] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    if (!isStaff) return;
    let cancelled = false;
    load<{ days: { date: string; minutes: number }[] }>(`/api/sprints/stats?user=${id}&from=${from}&to=${today}`)
      .then((r) => !cancelled && setTracked(new Map(r.days.map((d) => [d.date, d.minutes / 60]))))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id, from, today, isStaff, live.sprints]);

  useEffect(() => {
    if (!isStaff) return;
    load<{ reports: DailyReport[] }>(`/api/reports?user=${id}&from=${from}&to=${today}`).then((r) => setReports(r.reports));
  }, [id, from, today, isStaff, live.reports]);
  useEffect(() => {
    if (!isStaff) return;
    load<{ tasks: Task[] }>("/api/tasks").then((r) => setTasks(r.tasks.filter((t) => t.assignee_id === id)));
  }, [id, isStaff, live.tasks]);

  if (!isStaff) return <div className="p-8 text-sm text-muted">This page is for mentors and admins.</div>;
  if (!profile) return profileMap.size > 1 ? <div className="p-8 text-sm text-muted">This person isn&apos;t in the hub.</div> : <Spinner />;
  if (!reports || !tasks) return <Spinner />;

  const dates = new Set(reports.map((r) => r.report_date));
  const hours = reports.reduce((s, r) => s + r.hours, 0);
  const blockers = reports.filter((r) => r.blockers);
  const open = tasks.filter((t) => t.status === "todo" || t.status === "in_progress");
  const range = Array.from({ length: days }, (_, i) => addDays(today, i - days + 1));
  const byDate = new Map(reports.map((r) => [r.report_date, r.hours]));
  const maxH = Math.max(8, ...reports.map((r) => r.hours), ...tracked.values());
  const verified = reports.reduce((s, r) => s + verifiedHours(r), 0);
  const player = game?.players.find((p) => p.user_id === id);
  const access = person ? ACCESS_META[person.access] : null;

  async function message() {
    const { channelId } = await api<{ channelId: string }>("/api/dm", { body: { userId: id } });
    router.push(`/hub/c/${channelId}`);
  }

  /** Reports are locked; deleting one lets the intern send that day again (today only). */
  async function removeReport(r: DailyReport) {
    const again = r.report_date === today ? " They can then send today's report again." : " It can't be sent again for a past day.";
    if (!confirm(`Delete ${profile!.full_name}'s report for ${formatDate(r.report_date)}, with its comments?${again}`)) return;
    try {
      await api(`/api/reports/${r.id}`, { method: "DELETE" });
      setReports((list) => list?.filter((x) => x.id !== r.id) ?? list);
    } catch (err) {
      alert((err as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 pt-5 pb-10 sm:px-8 sm:pt-8">
      <button onClick={() => (history.length > 1 ? router.back() : router.push("/hub/members"))} className="btn-ghost btn-sm -ml-3">
        <ArrowLeft size={16} /> Back
      </button>

      {/* Who */}
      <section className="card-dark flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <Avatar profile={profile} size={64} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-bold tracking-tight sm:text-3xl">{profile.full_name}</h1>
          <p className="truncate text-sm text-cream/60">{profile.title || profile.email}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {access && <span className={cn("pill", access.className)}>{access.label}</span>}
            {person?.enrollments.filter((e) => isLive(e) && e.internship).map((e) => (
              <span key={e.id} className="pill bg-white/10 text-cream">{e.internship}</span>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {id !== me.id && <button className="btn-lime btn-sm" onClick={message}><MessageSquare size={15} /> Message</button>}
          <a href={`mailto:${profile.email}`} className="btn-sm btn rounded-full border border-white/20 text-cream hover:bg-white/10"><Mail size={15} /> Email</a>
          {person?.phone && (
            <a href={`tel:${person.phone}`} className="btn-sm btn rounded-full border border-white/20 text-cream hover:bg-white/10"><Phone size={15} /> Call</a>
          )}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="eyebrow">{formatDate(from)} – {formatDate(today)}</p>
        <Segmented options={RANGES} value={days} onChange={setDays} />
      </div>

      {/* Numbers */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Stat label="Reported hours" value={hours.toFixed(1)} />
        <Stat label="Days reported" value={`${dates.size}`} sub={`of ${days}`} />
        <Stat label="Verified" value={verified.toFixed(1)} sub="hours from focus sprints" />
        <Stat label="Streak" value={`${streak(dates, today)}`} sub="days in a row" />
        <Stat label="Open tasks" value={`${open.length}`} sub={`${tasks.filter((t) => t.status === "done").length} done`} />
        <Stat label="Blockers" value={`${blockers.length}`} alert={blockers.length > 0} />
      </div>

      {/* Progress + kudos */}
      <div className="grid gap-4 lg:grid-cols-2">
        {player ? <LevelCard player={player} title="Progress" dark={false} /> : <div className="card min-h-40" />}
        <section className="card p-5">
          <h2 className="font-semibold">Kudos received{kudos?.length ? ` (${kudos.length})` : ""}</h2>
          {!kudos?.length ? (
            <p className="mt-2 text-sm text-muted">No kudos yet.</p>
          ) : (
            <div className="scroll-thin mt-3 max-h-56 space-y-2 overflow-y-auto">
              {kudos.slice(0, 10).map((k) => <KudosCard key={k.id} k={k} compact />)}
            </div>
          )}
        </section>
      </div>

      {/* Hours chart */}
      <section className="card p-5">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">Hours per day</h2>
          <span className="flex items-center gap-3 text-xs text-muted">
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-ink" /> Reported</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-cyan" /> Tracked (sprints)</span>
          </span>
        </div>
        <div className="mt-4 flex h-36 items-end gap-[3px]">
          {range.map((d) => {
            const h = byDate.get(d);
            const t = tracked.get(d);
            return (
              <div key={d} className="group relative flex h-full flex-1 items-end"
                title={`${formatDate(d)}: ${h ?? "no report"}${h !== undefined ? " h" : ""}${t ? ` · ${t.toFixed(1)} h tracked` : ""}`}>
                <div
                  className={cn("w-full rounded-t-[4px]", h === undefined ? "h-1 bg-line" : d === today ? "bg-lime" : "bg-ink")}
                  style={h !== undefined ? { height: `${Math.max(4, (h / maxH) * 100)}%` } : undefined}
                />
                {t ? (
                  <div className="absolute bottom-0 left-1/2 w-[40%] max-w-1.5 min-w-[2px] -translate-x-1/2 rounded-t-full bg-cyan"
                    style={{ height: `${Math.max(4, (t / maxH) * 100)}%` }} />
                ) : null}
              </div>
            );
          })}
        </div>
        <div className="mt-2 flex justify-between text-[11px] text-muted">
          <span>{formatDate(from)}</span>
          <span>Today</span>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Reports */}
        <section className="min-w-0 space-y-3">
          <h2 className="eyebrow">Daily reports ({reports.length})</h2>
          {reports.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-line-strong py-12 text-center text-sm text-muted">No reports in this period.</p>
          ) : (
            reports.map((r) => <ReportCard key={r.id} report={r} flags={reportFlags(r, reports)} onDelete={isAdmin ? () => removeReport(r) : undefined} />)
          )}
        </section>

        <aside className="space-y-5">
          {!!breaks?.length && (
            <section>
              <h2 className="eyebrow mb-3">Sprint breaks ({breaks.length})</h2>
              <div className="scroll-thin max-h-96 overflow-y-auto"><BreakList breaks={breaks} /></div>
            </section>
          )}

          {blockers.length > 0 && (
            <section>
              <h2 className="eyebrow mb-3">Recent blockers</h2>
              <div className="space-y-2">
                {blockers.slice(0, 5).map((r) => (
                  <div key={r.id} className="flex gap-2 rounded-2xl bg-orange-50 p-3 text-sm text-orange-900">
                    <OctagonAlert size={16} className="mt-0.5 shrink-0" />
                    <span><b>{formatDate(r.report_date)}:</b> {r.blockers}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="eyebrow">Tasks ({tasks.length})</h2>
              <Link href="/hub/tasks" className="text-xs font-medium underline">Task board</Link>
            </div>
            {tasks.length === 0 ? (
              <p className="rounded-3xl border border-dashed border-line-strong py-8 text-center text-sm text-muted">No tasks assigned.</p>
            ) : (
              <div className="card divide-y divide-line overflow-hidden">
                {[...tasks]
                  .sort((a, b) => ["in_progress", "todo", "done", "removed"].indexOf(a.status) - ["in_progress", "todo", "done", "removed"].indexOf(b.status))
                  .map((t) => (
                    <div key={t.id} className="flex items-start gap-3 p-3.5">
                      <span className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", STATUS_META[t.status].dot)} />
                      <div className="min-w-0 flex-1">
                        <p className={cn("text-sm font-medium", (t.status === "done" || t.status === "removed") && "text-muted line-through")}>{t.title}</p>
                        <p className="mt-0.5 text-xs text-muted">
                          {STATUS_META[t.status].label}
                          {t.due_date && ` · due ${formatDate(t.due_date)}`}
                        </p>
                      </div>
                      <PriorityBadge priority={t.priority} />
                    </div>
                  ))}
              </div>
            )}
          </section>

          {person && person.enrollments.length > 0 && (
            <section>
              <h2 className="eyebrow mb-3">Internships</h2>
              <div className="space-y-2">
                {person.enrollments.map((e) => {
                  const status = e.withdrawn ? "withdrawn" : e.status;
                  return (
                    <div key={e.id} className="card flex items-center justify-between gap-3 p-3.5">
                      <span className="min-w-0 text-sm font-medium">{e.internship || "Internship"}</span>
                      <span className={cn("pill shrink-0", ENROLLMENT_STATUS[status] ?? "bg-cream-2 text-muted")}>{status}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value, sub, alert }: { label: string; value: string; sub?: string; alert?: boolean }) {
  return (
    <div className="card p-4">
      <p className="eyebrow">{label}</p>
      <p className={cn("mt-1.5 text-2xl font-bold tracking-tight", alert && "text-orange-600")}>{value}</p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  );
}
