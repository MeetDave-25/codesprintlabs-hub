"use client";

import { CircleCheck, CircleDashed, CircleSlash, Minus, OctagonAlert, Plus, StickyNote, Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { minutesLabel } from "@/components/sprint/Sprint";
import { api } from "@/lib/api-client";
import { CONFIDENCE, MOODS } from "@/lib/gamify";
import type { DailyReport, Task } from "@/lib/types";
import { cn, localDate, toList } from "@/lib/utils";
import { Alert } from "@/components/ui";

export interface ReportFormState {
  report_date: string;
  hours: string;
  completed: string;
  in_progress: string;
  removed: string;
  blockers: string;
  notes: string;
  mood: number | null;
  confidence: number | null;
}

export const emptyReport = (date: string): ReportFormState => ({
  report_date: date,
  hours: "",
  completed: "",
  in_progress: "",
  removed: "",
  blockers: "",
  notes: "",
  mood: null,
  confidence: null,
});

export const reportToForm = (r: DailyReport): ReportFormState => ({
  report_date: r.report_date,
  hours: String(r.hours),
  completed: r.completed.join("\n"),
  in_progress: r.in_progress.join("\n"),
  removed: r.removed.join("\n"),
  blockers: r.blockers,
  notes: r.notes,
  mood: r.mood ?? null,
  confidence: r.confidence ?? null,
});

export const formToPayload = (f: ReportFormState) => ({
  report_date: f.report_date,
  hours: Number(f.hours),
  completed: toList(f.completed),
  in_progress: toList(f.in_progress),
  removed: toList(f.removed),
  blockers: f.blockers,
  notes: f.notes,
  mood: f.mood,
  confidence: f.confidence,
});

type ListKey = "completed" | "in_progress" | "removed";
type OptionalKey = "removed" | "blockers" | "notes";
const OPTIONAL: { key: OptionalKey; label: string }[] = [
  { key: "removed", label: "Dropped tasks" },
  { key: "blockers", label: "Blockers" },
  { key: "notes", label: "Notes" },
];

export function ReportForm({
  form,
  setForm,
  onDateChange,
  onSubmit,
  onReset,
  saving,
  isUpdate,
  message,
  tasks,
}: {
  form: ReportFormState;
  setForm: React.Dispatch<React.SetStateAction<ReportFormState>>;
  onDateChange: (date: string) => void;
  onSubmit: () => void;
  onReset: () => void;
  saving: boolean;
  isUpdate: boolean;
  message: { ok: boolean; text: string } | null;
  tasks: Task[];
}) {
  const set = (k: keyof ReportFormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const hours = Number(form.hours) || 0;
  const setHours = (h: number) => setForm((f) => ({ ...f, hours: String(Math.min(24, Math.max(0, Math.round(h * 4) / 4))) }));

  function addLine(k: ListKey, text: string) {
    setForm((f) => (toList(f[k]).includes(text) ? f : { ...f, [k]: f[k] ? `${f[k].trimEnd()}\n${text}` : text }));
  }

  const chips = tasks.filter((t) => t.status !== "todo");

  // Optional sections stay folded away until needed (or already filled in).
  const [opened, setOpened] = useState<Set<OptionalKey>>(new Set());
  const show = (k: OptionalKey) => !!form[k].trim() || opened.has(k);

  // Focus time tracked with sprints on this day.
  const { live } = useHub();
  const [tracked, setTracked] = useState<{ minutes: number; labels: string[] } | null>(null);
  useEffect(() => {
    let cancelled = false;
    api<{ tracked: { minutes: number; labels: string[] } }>(`/api/sprints?date=${form.report_date}`)
      .then((r) => !cancelled && setTracked(r.tracked))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [form.report_date, live.sprints]);
  const trackedHours = tracked ? Math.round((tracked.minutes / 60) * 4) / 4 : 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="card space-y-6 p-5 sm:p-6"
    >
      {/* Date + hours */}
      <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
        <div>
          <label className="label" htmlFor="date">Date</label>
          <input id="date" type="date" className="input sm:w-44" value={form.report_date} max={localDate()}
            onChange={(e) => e.target.value && onDateChange(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="hours">Hours worked</label>
          <div className="flex items-center gap-2">
            <button type="button" className="icon-btn h-12 w-12 border border-line-strong bg-paper" onClick={() => setHours(hours - 0.5)} aria-label="Decrease hours">
              <Minus size={18} />
            </button>
            <input id="hours" type="number" inputMode="decimal" step="0.25" min="0" max="24" required
              className="input h-12 w-24 text-center text-lg font-bold" value={form.hours} onChange={set("hours")} placeholder="0" />
            <button type="button" className="icon-btn h-12 w-12 border border-line-strong bg-paper" onClick={() => setHours(hours + 0.5)} aria-label="Increase hours">
              <Plus size={18} />
            </button>
          </div>
        </div>
      </div>
      <div className="no-scrollbar -mt-3 flex gap-2 overflow-x-auto">
        {[2, 4, 6, 8].map((h) => (
          <button type="button" key={h} onClick={() => setHours(h)}
            className={cn("min-h-9 shrink-0 rounded-full border px-4 text-sm font-semibold transition",
              hours === h ? "border-ink bg-ink text-lime" : "border-line-strong bg-paper hover:bg-cream-2")}>
            {h} h
          </button>
        ))}
      </div>

      {tracked && tracked.minutes > 0 && (
        <div className="-mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-line bg-cream-2/60 px-4 py-3 text-sm">
          <Timer size={16} className="shrink-0" />
          <span className="flex-1">
            Tracked <b>{minutesLabel(tracked.minutes)}</b> of focus sprints this day
          </span>
          {trackedHours > 0 && hours !== trackedHours && (
            <button type="button" className="btn-lime btn-sm" onClick={() => setHours(trackedHours)}>
              Use {trackedHours} h
            </button>
          )}
        </div>
      )}

      {/* Team Pulse */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <span className="label">How did today feel?</span>
          <div className="flex gap-1.5" role="radiogroup" aria-label="Mood">
            {MOODS.map((m) => (
              <button type="button" key={m.v} role="radio" aria-checked={form.mood === m.v} title={m.label}
                onClick={() => setForm((f) => ({ ...f, mood: f.mood === m.v ? null : m.v }))}
                className={cn("grid h-12 flex-1 place-items-center rounded-2xl border text-2xl transition active:scale-95",
                  form.mood === m.v ? "border-ink bg-lime" : "border-line bg-paper grayscale-[40%] hover:grayscale-0")}>
                <span aria-hidden>{m.emoji}</span>
                <span className="sr-only">{m.label}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="label">Confidence with your work</span>
          <div className="flex gap-1.5" role="radiogroup" aria-label="Confidence">
            {CONFIDENCE.map((c) => (
              <button type="button" key={c.v} role="radio" aria-checked={form.confidence === c.v} title={c.label}
                onClick={() => setForm((f) => ({ ...f, confidence: f.confidence === c.v ? null : c.v }))}
                className={cn("h-12 flex-1 rounded-2xl border text-sm font-bold transition active:scale-95",
                  form.confidence === c.v ? "border-ink bg-ink text-lime" : "border-line bg-paper hover:border-line-strong")}>
                {c.v}
              </button>
            ))}
          </div>
          <p className="hint">{form.confidence ? CONFIDENCE[form.confidence - 1].label : "1 = lost · 5 = nailing it"} · only mentors see this</p>
        </div>
      </div>

      {isUpdate && <Alert tone="warn">You already submitted a report for this day — saving will update it.</Alert>}

      {(chips.length > 0 || !!tracked?.labels.length) && (
        <div>
          <span className="label">Add from your task board{tracked?.labels.length ? " and sprints" : ""}</span>
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap">
            {tracked?.labels.filter((l) => !chips.some((t) => t.title === l)).map((l) => (
              <button type="button" key={`s-${l}`} onClick={() => addLine("completed", l)}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-line-strong bg-paper px-3.5 text-[13px] transition hover:border-ink hover:bg-lime">
                <Timer size={13} /> {l}
              </button>
            ))}
            {chips.map((t) => {
              const target: ListKey = t.status === "done" ? "completed" : t.status === "removed" ? "removed" : "in_progress";
              return (
                <button type="button" key={t.id} onClick={() => addLine(target, t.title)}
                  className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-line-strong bg-paper px-3.5 text-[13px] transition hover:border-ink hover:bg-lime">
                  <Plus size={13} /> {t.title}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <Field id="completed" icon={<CircleCheck size={17} className="text-green-600" />} label="Tasks completed"
        hint="One task per line" value={form.completed} onChange={set("completed")}
        placeholder={"Built login page UI\nFixed navbar bug on mobile"} />
      <Field id="in_progress" icon={<CircleDashed size={17} className="text-cyan-600" />} label="In progress / next"
        hint="One task per line" value={form.in_progress} onChange={set("in_progress")} placeholder="Connecting signup form to API" />
      {show("removed") && (
        <Field id="removed" icon={<CircleSlash size={17} className="text-red-500" />} label="Tasks removed / dropped"
          hint="Anything cancelled or taken off your list" value={form.removed} onChange={set("removed")}
          placeholder="Dark mode (moved to next sprint)" autoFocus={opened.has("removed")} />
      )}
      {show("blockers") && (
        <Field id="blockers" icon={<OctagonAlert size={17} className="text-orange-500" />} label="Blockers"
          hint="Anything stopping you? Your mentor will see this" value={form.blockers} onChange={set("blockers")} rows={2}
          autoFocus={opened.has("blockers")} />
      )}
      {show("notes") && (
        <Field id="notes" icon={<StickyNote size={17} className="text-muted" />} label="Notes / what I learned"
          value={form.notes} onChange={set("notes")} rows={2} autoFocus={opened.has("notes")} />
      )}
      {OPTIONAL.some((o) => !show(o.key)) && (
        <div className="flex flex-wrap gap-2">
          {OPTIONAL.filter((o) => !show(o.key)).map((o) => (
            <button type="button" key={o.key} onClick={() => setOpened((s) => new Set(s).add(o.key))}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-dashed border-line-strong px-4 text-sm font-medium text-muted transition hover:border-ink hover:text-ink">
              <Plus size={15} /> {o.label}
            </button>
          ))}
        </div>
      )}

      {message && <Alert tone={message.ok ? "ok" : "error"}>{message.text}</Alert>}

      {/* On phones the save button stays in reach above the tab bar while you scroll. */}
      <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 -mx-5 flex gap-2 border-t border-line bg-paper/95 px-5 py-3 backdrop-blur sm:static sm:mx-0 sm:justify-end sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none lg:bottom-0">
        <button type="button" className="btn-outline" onClick={onReset}>Reset</button>
        <button className="btn-primary flex-1 sm:min-w-44 sm:flex-none" disabled={saving}>
          {saving ? "Saving…" : isUpdate ? "Update report" : "Submit report"}
        </button>
      </div>
    </form>
  );
}

function Field({ id, icon, label, hint, rows = 3, ...props }: {
  id: string; icon: React.ReactNode; label: string; hint?: string; rows?: number; value: string; placeholder?: string; autoFocus?: boolean;
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
}) {
  return (
    <div>
      <label className="label flex items-center gap-2" htmlFor={id}>{icon} {label}</label>
      <textarea id={id} rows={rows} className="input resize-y leading-relaxed" {...props} />
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}
