import type { DailyReport } from "./types";

/**
 * Real hours. A report's hours are "verified" up to what focus sprints measured that day;
 * anything above is "self-reported" (and needs a reason when saved).
 */
export const SLACK_HOURS = 0.25;
/** When hours started being checked against the focus timer. */
export const VERIFIED_SINCE = "2026-12-24";

export const trackedHours = (r: Pick<DailyReport, "tracked_minutes">) => (r.tracked_minutes ?? 0) / 60;
export const verifiedHours = (r: DailyReport) => Math.min(r.hours, trackedHours(r));
export const selfHours = (r: DailyReport) => {
  const extra = r.hours - trackedHours(r);
  return extra > SLACK_HOURS ? extra : 0;
};

export const fmtHours = (h: number) => `${Math.round(h * 10) / 10} h`;

export interface ReportFlag {
  id: "gap" | "no-output" | "same-hours" | "late" | "long-day";
  label: string;
}

/**
 * Things a mentor should look at, for one report. `history` is that person's other
 * reports (any order), used for patterns like the same hours every day.
 */
export function reportFlags(r: DailyReport, history: DailyReport[] = []): ReportFlag[] {
  const flags: ReportFlag[] = [];
  const tracked = trackedHours(r);
  const extra = selfHours(r);
  // Timer-based checks only for reports saved since verified hours started (older ones had no timer rule).
  const timerEra = r.updated_at >= VERIFIED_SINCE;
  if (timerEra && extra >= 2) flags.push({ id: "gap", label: `${fmtHours(r.hours)} reported, ${fmtHours(tracked)} measured` });
  if (r.hours >= 6 && r.completed.length === 0) flags.push({ id: "no-output", label: `${fmtHours(r.hours)} with nothing completed` });
  if (r.hours > 12) flags.push({ id: "long-day", label: "Over 12 hours in a day" });

  const sent = new Date(r.created_at);
  if (timerEra && sent.getHours() >= 23 && tracked === 0 && r.hours >= 3) flags.push({ id: "late", label: "Sent late at night with no timer used" });

  // The same number of hours 5 reports in a row (this one and the 4 before it) looks copy-pasted.
  const before = history
    .filter((x) => x.user_id === r.user_id && x.report_date < r.report_date)
    .sort((a, b) => b.report_date.localeCompare(a.report_date))
    .slice(0, 4);
  if (r.hours > 0 && before.length === 4 && before.every((x) => x.hours === r.hours)) {
    flags.push({ id: "same-hours", label: `Exactly ${fmtHours(r.hours)} 5 days running` });
  }
  return flags;
}
