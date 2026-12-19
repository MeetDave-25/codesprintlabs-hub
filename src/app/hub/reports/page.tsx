"use client";

import { useCallback, useEffect, useState } from "react";
import { useHub } from "@/components/HubContext";
import { ReportCard } from "@/components/ReportCard";
import { PageHeader, Spinner } from "@/components/ui";
import { api } from "@/lib/client-api";
import type { DailyReport, Task } from "@/lib/types";
import { addDays, cn, formatDate, localDate, toList } from "@/lib/utils";

interface FormState {
  report_date: string;
  hours: string;
  completed: string;
  in_progress: string;
  removed: string;
  blockers: string;
  notes: string;
}

const empty = (date: string): FormState => ({
  report_date: date,
  hours: "",
  completed: "",
  in_progress: "",
  removed: "",
  blockers: "",
  notes: "",
});

const fromReport = (r: DailyReport): FormState => ({
  report_date: r.report_date,
  hours: String(r.hours),
  completed: r.completed.join("\n"),
  in_progress: r.in_progress.join("\n"),
  removed: r.removed.join("\n"),
  blockers: r.blockers,
  notes: r.notes,
});

export default function ReportsPage() {
  const { me, isAdmin } = useHub();
  const [reports, setReports] = useState<DailyReport[] | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [form, setForm] = useState<FormState>(() => empty(localDate()));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const historyUrl = `/api/reports?user=${me.id}&from=${addDays(localDate(), -90)}`;
  const load = useCallback(async () => {
    const res = await api<{ reports: DailyReport[] }>(historyUrl);
    setReports(res.reports);
  }, [historyUrl]);

  useEffect(() => {
    api<{ reports: DailyReport[] }>(historyUrl).then(({ reports: list }) => {
      setReports(list);
      const today = list.find((r) => r.report_date === localDate());
      if (today) setForm(fromReport(today));
    });
    api<{ tasks: Task[] }>("/api/tasks").then((r) => setTasks(r.tasks.filter((t) => t.assignee_id === me.id)));
  }, [historyUrl, me.id]);

  const existing = reports?.find((r) => r.report_date === form.report_date);
  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  function pickDate(date: string) {
    const r = reports?.find((x) => x.report_date === date);
    setForm(r ? fromReport(r) : empty(date));
    setMsg(null);
  }

  function addLine(k: "completed" | "in_progress" | "removed", text: string) {
    setForm((f) => (toList(f[k]).includes(text) ? f : { ...f, [k]: f[k] ? `${f[k].trimEnd()}\n${text}` : text }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await api("/api/reports", {
        method: "PUT",
        body: {
          report_date: form.report_date,
          hours: Number(form.hours),
          completed: toList(form.completed),
          in_progress: toList(form.in_progress),
          removed: toList(form.removed),
          blockers: form.blockers,
          notes: form.notes,
        },
      });
      await load();
      setMsg({ ok: true, text: existing ? "Report updated ✔" : "Report submitted ✔ — posted to #daily-reports" });
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  async function remove(r: DailyReport) {
    if (!confirm(`Delete your report for ${formatDate(r.report_date)}?`)) return;
    await api(`/api/reports/${r.id}`, { method: "DELETE" });
    await load();
    if (r.report_date === form.report_date) setForm(empty(form.report_date));
  }

  const weekStart = addDays(localDate(), -6);
  const weekHours = (reports ?? []).filter((r) => r.report_date >= weekStart).reduce((s, r) => s + r.hours, 0);
  const monthStart = addDays(localDate(), -29);
  const monthHours = (reports ?? []).filter((r) => r.report_date >= monthStart).reduce((s, r) => s + r.hours, 0);
  const chips = tasks.filter((t) => t.status !== "todo");

  return (
    <div>
      <PageHeader title="Daily report" subtitle="Log what you worked on today. Mentors review every report.">
        <div className="rounded-lg bg-zinc-50 px-3 py-1.5 text-sm">
          Last 7 days: <b>{weekHours.toFixed(1)} h</b>
        </div>
        <div className="rounded-lg bg-zinc-50 px-3 py-1.5 text-sm">
          Last 30 days: <b>{monthHours.toFixed(1)} h</b>
        </div>
      </PageHeader>

      <div className="grid gap-6 p-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <form onSubmit={submit} className="card h-fit space-y-4 p-5">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className="label" htmlFor="date">Date</label>
              <input id="date" type="date" className="input" value={form.report_date} max={localDate()}
                onChange={(e) => e.target.value && pickDate(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="hours">Hours worked</label>
              <input id="hours" type="number" step="0.25" min="0" max="24" required className="input w-28"
                value={form.hours} onChange={set("hours")} placeholder="0" />
            </div>
            <div className="flex gap-1 pb-0.5">
              {[2, 4, 6, 8].map((h) => (
                <button type="button" key={h} onClick={() => setForm((f) => ({ ...f, hours: String(h) }))}
                  className={cn("rounded-md border px-2.5 py-1.5 text-xs font-semibold",
                    Number(form.hours) === h ? "border-brand-600 bg-brand-600 text-white" : "border-zinc-300 hover:bg-zinc-50")}>
                  {h}h
                </button>
              ))}
            </div>
          </div>
          {existing && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              You already submitted a report for this day — saving will update it.
            </p>
          )}

          {chips.length > 0 && (
            <div>
              <span className="label">Quick add from your task board</span>
              <div className="flex flex-wrap gap-1.5">
                {chips.map((t) => {
                  const target = t.status === "done" ? "completed" : t.status === "removed" ? "removed" : "in_progress";
                  const icon = t.status === "done" ? "✅" : t.status === "removed" ? "🗑️" : "🔄";
                  return (
                    <button type="button" key={t.id} onClick={() => addLine(target, t.title)}
                      className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs hover:border-brand-500 hover:bg-brand-50">
                      {icon} {t.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <Field id="completed" label="✅ Tasks completed" hint="One per line" value={form.completed} onChange={set("completed")}
            placeholder={"Built login page UI\nFixed navbar bug on mobile"} />
          <Field id="in_progress" label="🔄 In progress / next" hint="One per line" value={form.in_progress} onChange={set("in_progress")}
            placeholder="Connecting signup form to API" />
          <Field id="removed" label="🗑️ Tasks removed / dropped" hint="One per line — anything cancelled or taken off your list"
            value={form.removed} onChange={set("removed")} placeholder="Dark mode (moved to next sprint)" />
          <Field id="blockers" label="⛔ Blockers" hint="Anything stopping you? Your mentor will see it" value={form.blockers}
            onChange={set("blockers")} rows={2} />
          <Field id="notes" label="📝 Notes / what I learned" value={form.notes} onChange={set("notes")} rows={2} />

          {msg && (
            <p className={cn("rounded-lg px-3 py-2 text-sm", msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")}>
              {msg.text}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => pickDate(form.report_date)}>Reset</button>
            <button className="btn-primary" disabled={saving}>
              {saving ? "Saving…" : existing ? "Update report" : "Submit report"}
            </button>
          </div>
        </form>

        <section>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-zinc-500">Your reports</h2>
          {reports === null ? (
            <Spinner />
          ) : reports.length === 0 ? (
            <div className="card p-8 text-center text-sm text-zinc-500">No reports yet — submit your first one!</div>
          ) : (
            <div className="space-y-4">
              {reports.map((r) => (
                <ReportCard key={r.id} report={r}
                  onEdit={() => { pickDate(r.report_date); window.scrollTo({ top: 0 }); }}
                  onDelete={r.user_id === me.id || isAdmin ? () => remove(r) : undefined} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Field({ id, label, hint, rows = 3, ...props }: {
  id: string; label: string; hint?: string; rows?: number; value: string; placeholder?: string;
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
}) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <textarea id={id} rows={rows} className="input resize-y" {...props} />
      {hint && <p className="mt-1 text-xs text-zinc-400">{hint}</p>}
    </div>
  );
}
