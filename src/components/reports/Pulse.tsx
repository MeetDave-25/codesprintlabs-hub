"use client";

import { HeartHandshake } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/ui";
import { CONFIDENCE, MOODS } from "@/lib/gamify";
import type { DailyReport, Profile } from "@/lib/types";
import { addDays, cn } from "@/lib/utils";

/** Mood 1–5 → cell colour (rough = warm, great = lime). */
const MOOD_BG = ["", "bg-red-200", "bg-orange-100", "bg-cream-2", "bg-lime-soft", "bg-lime"];

/** Interns whose last 3 reports were all rough (mood 1–2). */
export function roughStreaks(reports: DailyReport[], interns: Profile[]) {
  return interns.filter((p) => {
    const last = reports
      .filter((r) => r.user_id === p.id)
      .sort((a, b) => b.report_date.localeCompare(a.report_date))
      .slice(0, 3);
    return last.length === 3 && last.every((r) => r.mood != null && r.mood <= 2);
  });
}

/**
 * Team Pulse for mentors: each intern's mood over the last 7 days, plus a
 * heads-up for anyone who has had 3 rough days in a row.
 */
export function PulseHeatmap({ reports, interns, today }: { reports: DailyReport[]; interns: Profile[]; today: string }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const byKey = new Map(reports.map((r) => [`${r.user_id}:${r.report_date}`, r]));
  const rough = roughStreaks(reports, interns);
  const withMood = reports.filter((r) => r.mood && days.includes(r.report_date));
  const avg = withMood.length ? withMood.reduce((s, r) => s + (r.mood ?? 0), 0) / withMood.length : null;
  const conf = reports.filter((r) => r.confidence && days.includes(r.report_date));
  const avgConf = conf.length ? conf.reduce((s, r) => s + (r.confidence ?? 0), 0) / conf.length : null;

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="eyebrow">Team pulse · last 7 days</h2>
        <p className="text-xs text-muted">
          {avg ? <>Avg mood <b className="text-ink">{MOODS[Math.round(avg) - 1].emoji} {avg.toFixed(1)}</b></> : "No moods shared yet"}
          {avgConf ? <> · Avg confidence <b className="text-ink">{avgConf.toFixed(1)}/5</b></> : null}
        </p>
      </div>

      {rough.length > 0 && (
        <div className="mb-3 space-y-2">
          {rough.map((p) => (
            <Link key={p.id} href={`/hub/interns/${p.id}`}
              className="flex items-center gap-3 rounded-3xl border border-amber-200 bg-amber-50 p-3.5 text-amber-950 transition hover:border-amber-400">
              <HeartHandshake size={20} className="shrink-0" />
              <span className="min-w-0 flex-1 text-sm">
                <b>{p.full_name}</b> has had 3 rough days in a row. A quick check-in could help.
              </span>
              <span className="text-xs font-semibold underline">Open</span>
            </Link>
          ))}
        </div>
      )}

      <div className="card overflow-x-auto p-2 sm:p-4">
        {interns.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">No interns yet.</p>
        ) : (
          <table className="w-full table-fixed border-separate border-spacing-1 text-sm">
            <thead>
              <tr className="text-xs text-muted">
                <th className="w-24 text-left font-semibold sm:w-56">Intern</th>
                {days.map((d) => (
                  <th key={d} className="font-semibold">
                    {new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { weekday: "short" }).slice(0, 2)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {interns.map((p) => (
                <tr key={p.id}>
                  <td className="pr-2">
                    <Link href={`/hub/interns/${p.id}`} className="flex items-center gap-2 hover:underline">
                      <Avatar profile={p} size={24} />
                      <span className="min-w-0 truncate font-medium">
                        <span className="sm:hidden">{p.full_name.split(" ")[0]}</span>
                        <span className="hidden sm:inline">{p.full_name}</span>
                      </span>
                    </Link>
                  </td>
                  {days.map((d) => {
                    const r = byKey.get(`${p.id}:${d}`);
                    const title = r
                      ? `${d}: ${r.mood ? MOODS[r.mood - 1].label : "no mood"}${r.confidence ? ` · ${CONFIDENCE[r.confidence - 1].label}` : ""}`
                      : `${d}: no report`;
                    return (
                      <td key={d} title={title}
                        className={cn("h-9 rounded-lg text-center text-base sm:h-10 sm:rounded-xl sm:text-lg",
                          r ? (r.mood ? MOOD_BG[r.mood] : "bg-paper ring-1 ring-line") : "bg-transparent ring-1 ring-dashed ring-line")}>
                        {r?.mood ? MOODS[r.mood - 1].emoji : r ? <span className="text-xs text-muted">✓</span> : ""}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
