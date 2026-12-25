import type { DailyReport } from "./types";

/**
 * Verified hours. From SPRINTS_FROM on, a report's hours are verified up to what focus sprints
 * measured that day. Reports before that day are verified in full.
 * All reported hours still count in totals; working without a sprint is never a warning.
 */
export const SPRINTS_FROM = "2026-12-26"; // report date
export const SLACK_HOURS = 0.25;

export const trackedHours = (r: Pick<DailyReport, "tracked_minutes">) => (r.tracked_minutes ?? 0) / 60;
export const verifiedHours = (r: DailyReport) =>
  r.report_date < SPRINTS_FROM ? r.hours : Math.min(r.hours, trackedHours(r));
export const selfHours = (r: DailyReport) => {
  const extra = r.hours - verifiedHours(r);
  return extra > SLACK_HOURS ? extra : 0;
};

export const fmtHours = (h: number) => `${Math.round(h * 10) / 10} h`;

export interface ReportFlag {
  id: "no-output" | "same-hours" | "long-day";
  label: string;
}

/**
 * Things a mentor should look at, for one report. `history` is that person's other
 * reports (any order), used for patterns like the same hours every day.
 * Not using the focus timer is never a flag.
 */
export function reportFlags(r: DailyReport, history: DailyReport[] = []): ReportFlag[] {
  const flags: ReportFlag[] = [];
  if (r.hours >= 6 && r.completed.length === 0) flags.push({ id: "no-output", label: `${fmtHours(r.hours)} with nothing completed` });
  if (r.hours > 12) flags.push({ id: "long-day", label: "Over 12 hours in a day" });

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
