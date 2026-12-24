"use client";

import { ClipboardList } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { ReportCard } from "@/components/reports/ReportCard";
import { emptyReport, formToPayload, ReportForm, reportToForm, type ReportFormState } from "@/components/reports/ReportForm";
import { EmptyState, PageHeader, Spinner } from "@/components/ui";
import { useWork } from "@/components/work/useWork";
import { api, cached } from "@/lib/api-client";
import type { DailyReport, Task } from "@/lib/types";
import { addDays, formatDate, localDate } from "@/lib/utils";

export default function ReportsPage() {
  const { me, isAdmin, live } = useHub();
  const historyUrl = `/api/reports?user=${me.id}&from=${addDays(localDate(), -90)}`;
  const [reports, setReports] = useState<DailyReport[] | null>(() => cached<{ reports: DailyReport[] }>(historyUrl)?.reports ?? null);
  const [tasks, setTasks] = useState<Task[]>(
    () => cached<{ tasks: Task[] }>("/api/tasks")?.tasks.filter((t) => t.assignee_id === me.id) ?? [],
  );
  // Today's saved report fills the form, from the cache at once if we have it.
  const [cachedToday] = useState(() => reports?.find((r) => r.report_date === localDate()));
  const [form, setForm] = useState<ReportFormState>(() => (cachedToday ? reportToForm(cachedToday) : emptyReport(localDate())));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => {
    const res = await api<{ reports: DailyReport[] }>(historyUrl);
    setReports(res.reports);
  }, [historyUrl]);

  useEffect(() => {
    api<{ reports: DailyReport[] }>(historyUrl).then(({ reports: list }) => {
      setReports(list);
      const today = list.find((r) => r.report_date === localDate());
      // Don't overwrite what the person may already be typing into the cached copy.
      if (today && !cachedToday) setForm(reportToForm(today));
    });
    api<{ tasks: Task[] }>("/api/tasks").then((r) => setTasks(r.tasks.filter((t) => t.assignee_id === me.id)));
  }, [historyUrl, me.id, cachedToday]);

  // Live: keep history and my tasks fresh (without touching the form being edited).
  useEffect(() => {
    if (!live.reports) return;
    api<{ reports: DailyReport[] }>(historyUrl).then((r) => setReports(r.reports));
  }, [live.reports, historyUrl]);
  useEffect(() => {
    if (!live.tasks) return;
    api<{ tasks: Task[] }>("/api/tasks").then((r) => setTasks(r.tasks.filter((t) => t.assignee_id === me.id)));
  }, [live.tasks, me.id]);

  // Tasks sent in on the website that day are offered as one-tap "completed" lines too.
  const { work } = useWork();
  const fromWebsite: Task[] = (work?.tasks ?? [])
    .filter((t) => t.submittedAt && t.status !== "rejected" && localDate(new Date(t.submittedAt)) === form.report_date)
    .map((t) => ({
      id: `website-${t.id}`, title: t.title, description: "", status: "done", priority: "medium",
      assignee_id: me.id, created_by: null, due_date: null, created_at: t.submittedAt!, updated_at: t.submittedAt!,
    }));

  const existing = reports?.find((r) => r.report_date === form.report_date);

  function pickDate(date: string) {
    const r = reports?.find((x) => x.report_date === date);
    setForm(r ? reportToForm(r) : emptyReport(date));
    setMsg(null);
  }

  async function submit() {
    setSaving(true);
    setMsg(null);
    try {
      await api("/api/reports", { method: "PUT", body: formToPayload(form) });
      await load();
      setMsg({ ok: true, text: existing ? "Report updated." : "Report submitted — it's been posted to #daily-reports." });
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
    if (r.report_date === form.report_date) setForm(emptyReport(form.report_date));
  }

  const since = (days: number) => addDays(localDate(), -(days - 1));
  const sum = (from: string) => (reports ?? []).filter((r) => r.report_date >= from).reduce((s, r) => s + r.hours, 0);

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        eyebrow="Daily report"
        title={<>Log your <em>day.</em></>}
        subtitle="Hours worked, what you finished, and what you dropped. Your mentor reviews every report."
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:w-auto">
            <div className="rounded-2xl bg-ink px-4 py-2.5 text-cream">
              <div className="text-[11px] text-cream/50 uppercase">7 days</div>
              <div className="text-lg font-bold text-lime">{sum(since(7)).toFixed(1)} h</div>
            </div>
            <div className="card px-4 py-2.5">
              <div className="text-[11px] text-muted uppercase">30 days</div>
              <div className="text-lg font-bold">{sum(since(30)).toFixed(1)} h</div>
            </div>
          </div>
        }
      />

      <div className="grid gap-6 px-4 pb-8 sm:px-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="xl:sticky xl:top-4 xl:self-start">
          <ReportForm
            form={form}
            setForm={setForm}
            onDateChange={pickDate}
            onSubmit={submit}
            onReset={() => pickDate(form.report_date)}
            saving={saving}
            isUpdate={!!existing}
            message={msg}
            tasks={[...fromWebsite, ...tasks]}
          />
        </div>

        <section>
          <h2 className="eyebrow mb-3">Your reports</h2>
          {reports === null ? (
            <Spinner />
          ) : reports.length === 0 ? (
            <EmptyState icon={<ClipboardList size={22} />} title="No reports yet" text="Submit your first daily report to start your streak." />
          ) : (
            <div className="space-y-3">
              {reports.map((r) => (
                <ReportCard
                  key={r.id}
                  report={r}
                  onEdit={() => {
                    pickDate(r.report_date);
                    document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  onDelete={r.user_id === me.id || isAdmin ? () => remove(r) : undefined}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
