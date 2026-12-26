"use client";

import { ClipboardList, Lock } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { ReportCard } from "@/components/reports/ReportCard";
import { emptyReport, formToPayload, ReportForm, type ReportFormState } from "@/components/reports/ReportForm";
import { EmptyState, PageHeader, Spinner } from "@/components/ui";
import { useWork } from "@/components/work/useWork";
import { api, cached, loadDraft, saveDraft } from "@/lib/api-client";
import type { DailyReport, Task } from "@/lib/types";
import { addDays, formatDate, localDate } from "@/lib/utils";

export default function ReportsPage() {
  const { me, isAdmin, live } = useHub();
  const historyUrl = `/api/reports?user=${me.id}&from=${addDays(localDate(), -90)}`;
  const [reports, setReports] = useState<DailyReport[] | null>(() => cached<{ reports: DailyReport[] }>(historyUrl)?.reports ?? null);
  const [totalHours, setTotalHours] = useState(() => cached<{ total_hours?: number }>(historyUrl)?.total_hours);
  const [tasks, setTasks] = useState<Task[]>(
    () => cached<{ tasks: Task[] }>("/api/tasks")?.tasks.filter((t) => t.assignee_id === me.id) ?? [],
  );
  // Reports are for today only and lock once submitted, so the form is always a fresh one for today.
  // What was typed is kept on this device, so opening Chat halfway doesn't lose it.
  const draftKey = `report:${me.id}`;
  const [form, setForm] = useState<ReportFormState>(() => {
    const draft = loadDraft<ReportFormState>(draftKey);
    return draft?.report_date === localDate() ? { ...emptyReport(localDate()), ...draft } : emptyReport(localDate());
  });
  useEffect(() => saveDraft(draftKey, form), [draftKey, form]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => {
    const res = await api<{ reports: DailyReport[]; total_hours: number }>(historyUrl);
    setReports(res.reports);
    setTotalHours(res.total_hours);
  }, [historyUrl]);

  useEffect(() => {
    api<{ reports: DailyReport[]; total_hours: number }>(historyUrl).then((r) => {
      setReports(r.reports);
      setTotalHours(r.total_hours);
    });
    api<{ tasks: Task[] }>("/api/tasks").then((r) => setTasks(r.tasks.filter((t) => t.assignee_id === me.id)));
  }, [historyUrl, me.id]);

  // Live: keep history and my tasks fresh (without touching the form being edited).
  useEffect(() => {
    if (!live.reports) return;
    api<{ reports: DailyReport[]; total_hours: number }>(historyUrl).then((r) => {
      setReports(r.reports);
      setTotalHours(r.total_hours);
    });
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

  const today = localDate();
  const submittedToday = reports?.find((r) => r.report_date === today);

  async function submit() {
    if (!confirm("Submit today's report? Once it's in, it can't be changed.")) return;
    setSaving(true);
    setMsg(null);
    try {
      // Always today (the page may have been left open past midnight).
      await api("/api/reports", { method: "PUT", body: formToPayload({ ...form, report_date: localDate() }) });
      await load();
      setForm(emptyReport(localDate()));
      document.querySelector("main")?.scrollTo({ top: 0 }); // show "Today's report is in"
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
  }

  // Older reports stay folded away: on a phone, weeks of them make a very long page.
  const [shown, setShown] = useState(5);
  const since = (days: number) => addDays(localDate(), -(days - 1));
  const sum = (from: string) => (reports ?? []).filter((r) => r.report_date >= from).reduce((s, r) => s + r.hours, 0);

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        eyebrow="Daily report"
        title={<>Log your <em>day.</em></>}
        subtitle={<span className="hidden sm:inline">Hours worked, what you finished, and what you dropped. Your mentor reviews every report.</span>}
        actions={
          <div className="grid w-full grid-cols-3 gap-2 sm:w-auto sm:min-w-max">
            <div className="rounded-2xl bg-ink px-3 py-2 whitespace-nowrap text-cream sm:px-4 sm:py-2.5">
              <div className="text-[11px] text-cream/50 uppercase">Total</div>
              <div className="text-lg font-bold text-lime">{totalHours?.toFixed(1) ?? "—"} h</div>
            </div>
            <div className="rounded-2xl border border-line bg-paper px-3 py-2 whitespace-nowrap sm:px-4 sm:py-2.5">
              <div className="text-[11px] text-muted uppercase">7 days</div>
              <div className="text-lg font-bold">{sum(since(7)).toFixed(1)} h</div>
            </div>
            <div className="rounded-2xl border border-line bg-paper px-3 py-2 whitespace-nowrap sm:px-4 sm:py-2.5">
              <div className="text-[11px] text-muted uppercase">30 days</div>
              <div className="text-lg font-bold">{sum(since(30)).toFixed(1)} h</div>
            </div>
          </div>
        }
      />

      <div className="grid gap-6 px-4 pb-8 sm:px-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="xl:sticky xl:top-4 xl:self-start">
          {reports === null ? (
            <Spinner />
          ) : submittedToday ? (
            <div className="card space-y-3 p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-lime"><Lock size={20} /></span>
                <div>
                  <h2 className="font-bold">Today&apos;s report is in</h2>
                  <p className="text-sm text-muted">
                    Submitted and locked: {submittedToday.hours} h · {submittedToday.completed.length} completed. Your mentor can see it in #daily-reports.
                  </p>
                </div>
              </div>
              <p className="hint">Reports can&apos;t be changed after they&apos;re sent. Your next report opens tomorrow.</p>
            </div>
          ) : (
            <ReportForm
              form={form}
              setForm={setForm}
              onSubmit={submit}
              onReset={() => {
                if (!confirm("Clear everything you typed in this report?")) return;
                setForm(emptyReport(localDate()));
                setMsg(null);
              }}
              saving={saving}
              message={msg}
              tasks={[...fromWebsite, ...tasks]}
            />
          )}
        </div>

        <section>
          <h2 className="eyebrow mb-3">Your reports</h2>
          {reports === null ? (
            <Spinner />
          ) : reports.length === 0 ? (
            <EmptyState icon={<ClipboardList size={22} />} title="No reports yet" text="Submit your first daily report to start your streak." />
          ) : (
            <div className="space-y-3">
              {reports.slice(0, shown).map((r) => (
                <ReportCard
                  key={r.id}
                  report={r}
                  onDelete={isAdmin ? () => remove(r) : undefined}
                />
              ))}
              {reports.length > shown && (
                <button type="button" className="btn-outline w-full" onClick={() => setShown((n) => n + 10)}>
                  Show older reports ({reports.length - shown})
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
