"use client";

import { CircleCheck, CircleDashed, CircleSlash, Minus, OctagonAlert, Plus, StickyNote, Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { minutesLabel } from "@/components/sprint/Sprint";
import { load } from "@/lib/api-client";
import { CONFIDENCE, MOODS } from "@/lib/gamify";
import type { Task } from "@/lib/types";
import { cn, formatDate, toList } from "@/lib/utils";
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
  extra_reason: string;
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
  extra_reason: "",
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
  extra_reason: f.extra_reason,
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
  onSubmit,
  onReset,
  saving,
  message,
  tasks,
}: {
  form: ReportFormState;
  setForm: React.Dispatch<React.SetStateAction<ReportFormState>>;
  onSubmit: () => void;
  onReset: () => void;
  saving: boolean;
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

  const typed = [form.completed, form.in_progress, form.removed, form.blockers, form.notes, form.extra_reason].some((s) => s.trim());

  // Optional sections stay folded away until needed (or already filled in).
  const [opened, setOpened] = useState<Set<OptionalKey>>(new Set());
  const show = (k: OptionalKey) => !!form[k].trim() || opened.has(k);

  // Focus time tracked with sprints on this day.
  const { live } = useHub();
  const [tracked, setTracked] = useState<{ minutes: number; labels: string[] } | null>(null);
  useEffect(() => {
    let cancelled = false;
    load<{ tracked: { minutes: number; labels: string[] } }>(`/api/sprints?date=${form.report_date}`)
      .then((r) => {
        if (cancelled) return;
        setTracked(r.tracked);
        // A new report starts from the measured time (whole quarter hours, never more than measured).
        const measured = Math.floor(r.tracked.minutes / 15) / 4;
        if (measured > 0) setForm((f) => (f.hours === "" ? { ...f, hours: String(measured) } : f));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [form.report_date, live.mySprint, setForm]);
  const trackedHours = tracked ? Math.floor(tracked.minutes / 15) / 4 : 0;
  // Hours without the focus timer count too; they just need a short note (15 min of slack).
  const extra = tracked ? Math.max(0, hours - tracked.minutes / 60) : 0;
  const needsReason = extra > 0.25;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="card space-y-6 p-4 pb-0 sm:p-6"
    >
      {/* Date + hours */}
      <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)]">
        <div>
          <span className="label hidden sm:block">Date</span>
          <div className="text-sm font-semibold whitespace-nowrap sm:flex sm:h-12 sm:items-center sm:rounded-2xl sm:border sm:border-line-strong sm:px-4 sm:text-[15px] sm:font-normal" aria-label="Report date">
            Today · {formatDate(form.report_date)}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="hours">Hours worked</label>
          <div className="flex items-center gap-2">
            <button type="button" className="icon-btn h-12 w-12 border border-line-strong bg-paper" onClick={() => setHours(hours - 0.5)} aria-label="Decrease hours">
              <Minus size={18} />
            </button>
            <input id="hours" type="number" inputMode="decimal" step="0.25" min="0" max="24" required
              className="input h-12 min-w-0 flex-1 text-center text-lg font-bold sm:max-w-24" value={form.hours} onChange={set("hours")} placeholder="0" />
            <button type="button" className="icon-btn h-12 w-12 border border-line-strong bg-paper" onClick={() => setHours(hours + 0.5)} aria-label="Increase hours">
              <Plus size={18} />
            </button>
          </div>
        </div>
      </div>
      <div className="-mt-3 grid grid-cols-4 gap-2 sm:flex">
        {[2, 4, 6, 8].map((h) => (
          <button type="button" key={h} onClick={() => setHours(h)}
            className={cn("min-h-11 rounded-full border px-2 text-sm sm:min-h-9 sm:px-4 font-semibold transition",
              hours === h ? "border-ink bg-ink text-lime" : "border-line-strong bg-paper hover:bg-cream-2")}>
            {h} h
          </button>
        ))}
      </div>

      {tracked && (
        <div className="-mt-2 space-y-3 rounded-2xl border border-line bg-cream-2/60 px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Timer size={16} className="shrink-0" />
            <span className="min-w-0 flex-1">
              {tracked.minutes > 0 ? (
                <>
                  <b>{minutesLabel(tracked.minutes)}</b> from focus sprints: <b className="text-ink">verified</b>. Worked without one too? Add those hours above.
                </>
              ) : (
                <>No focus sprint today? Enter the hours you worked, they still count. Only sprint time shows as <b>verified</b>.</>
              )}
            </span>
            {trackedHours > 0 && hours < trackedHours && (
              <button type="button" className="btn-lime btn-sm" onClick={() => setHours(trackedHours)}>
                Use {trackedHours} h
              </button>
            )}
          </div>
          {needsReason && (
            <div>
              <label className="label" htmlFor="extra_reason">
                {Math.round(extra * 4) / 4 || 0.25} h without a sprint: what did you work on?
              </label>
              <textarea id="extra_reason" rows={2} maxLength={300} required className="input"
                value={form.extra_reason} onChange={set("extra_reason")}
                placeholder="e.g. Worked on the login page during my break" />
              <p className="hint">A few words is enough. Your mentor sees this note.</p>
            </div>
          )}
        </div>
      )}

      {/* Team Pulse */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
        <div>
          <span className="label">How did today feel?</span>
          <div className="flex gap-1.5" role="radiogroup" aria-label="Mood">
            {MOODS.map((m) => (
              <button type="button" key={m.v} role="radio" aria-checked={form.mood === m.v} title={m.label}
                onClick={() => setForm((f) => ({ ...f, mood: f.mood === m.v ? null : m.v }))}
                className={cn("flex h-16 min-w-0 flex-1 flex-col items-center justify-center rounded-2xl border text-2xl leading-none transition active:scale-95",
                  form.mood === m.v ? "border-ink bg-lime" : "border-line bg-paper grayscale-[40%] hover:grayscale-0")}>
                <span aria-hidden>{m.emoji}</span>
                <span className="mt-1.5 text-[11px] font-medium">{m.label}</span>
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
                className={cn("h-12 min-w-0 flex-1 rounded-2xl border text-sm font-bold sm:h-16 transition active:scale-95",
                  form.confidence === c.v ? "border-ink bg-ink text-lime" : "border-line bg-paper hover:border-line-strong")}>
                {c.v}
              </button>
            ))}
          </div>
          <p className="hint">{form.confidence ? CONFIDENCE[form.confidence - 1].label : "1 = lost · 5 = nailing it"} · only mentors see this</p>
        </div>
      </div>


      {(chips.length > 0 || !!tracked?.labels.length) && (
        <div>
          <span className="label">Add from your task board{tracked?.labels.length ? " and sprints" : ""}</span>
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap">
            {tracked?.labels.filter((l) => !chips.some((t) => t.title === l)).map((l) => (
              <button type="button" key={`s-${l}`} onClick={() => addLine("completed", l)}
                className="inline-flex min-h-11 max-w-[70vw] shrink-0 items-center gap-1.5 rounded-full border border-line-strong bg-paper px-3.5 text-[13px] sm:min-h-9 sm:max-w-xs transition hover:border-ink hover:bg-lime">
                <Timer size={13} className="shrink-0" /> <span className="truncate">{l}</span>
              </button>
            ))}
            {chips.map((t) => {
              const target: ListKey = t.status === "done" ? "completed" : t.status === "removed" ? "removed" : "in_progress";
              return (
                <button type="button" key={t.id} onClick={() => addLine(target, t.title)}
                  className="inline-flex min-h-11 max-w-[70vw] shrink-0 items-center gap-1.5 rounded-full border border-line-strong bg-paper px-3.5 text-[13px] sm:min-h-9 sm:max-w-xs transition hover:border-ink hover:bg-lime">
                  <Plus size={13} className="shrink-0" /> <span className="truncate">{t.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <Field id="completed" icon={<CircleCheck size={17} className="text-green-600" />} label="Tasks completed"
        hint="One task per line. Each new, clear task earns XP; repeats don't." value={form.completed} onChange={set("completed")}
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
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-dashed border-line-strong px-3.5 sm:px-4 text-sm font-medium text-muted transition hover:border-ink hover:text-ink">
              <Plus size={15} /> {o.label}
            </button>
          ))}
        </div>
      )}

      <p className="hint -mt-2">Reports lock once submitted: check everything before you send it.</p>

      {message && <Alert tone={message.ok ? "ok" : "error"}>{message.text}</Alert>}

      {/* On phones the save button stays in reach above the tab bar while you scroll. */}
      <div className="sticky bottom-0 z-10 -mx-4 flex gap-2 rounded-b-3xl border-t border-line bg-paper px-4 py-3 sm:static sm:mx-0 sm:justify-end sm:border-0 sm:p-0">
        {typed && <button type="button" className="btn-outline" onClick={onReset}>Clear</button>}
        <button className="btn-primary flex-1 sm:min-w-44 sm:flex-none" disabled={saving}>
          {saving ? "Submitting…" : "Submit report"}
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
      <textarea id={id} rows={rows} className="input field-sizing-content max-h-80 min-h-20 resize-y leading-relaxed" {...props} />
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}
