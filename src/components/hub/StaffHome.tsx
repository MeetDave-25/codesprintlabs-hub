"use client";

import { ArrowUpRight, Hash, HeartHandshake, Heart, OctagonAlert, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { roughStreaks } from "@/components/reports/Pulse";
import { reportFlags } from "@/lib/hours";
import { BreakList, useBreaks } from "@/components/sprint/Breaks";
import { SprintingNow } from "@/components/sprint/Sprint";
import { GiveKudosSheet, KudosCard } from "@/components/team/Kudos";
import { Leaderboard } from "@/components/team/Progress";
import { useGame, useKudos } from "@/components/team/useGame";
import { Avatar, Spinner } from "@/components/ui";
import { cached, load } from "@/lib/api-client";
import type { DailyReport } from "@/lib/types";
import { addDays, formatDate, localDate } from "@/lib/utils";
import { EnableNotificationsCard } from "./NotificationSettings";
import { InstallCard } from "./InstallApp";
import { useHub } from "./HubContext";

/**
 * Home for mentors and admins: they don't log hours, so instead of a report
 * form they get the team at a glance: who reported, who needs help, who's working.
 */
export function StaffHome() {
  const { me, profiles, profileMap, channels, live } = useHub();
  const today = localDate();
  const reportsUrl = `/api/reports?from=${addDays(today, -13)}&to=${today}`;
  const [reports, setReports] = useState<DailyReport[] | null>(() => cached<{ reports: DailyReport[] }>(reportsUrl)?.reports ?? null);
  const [giving, setGiving] = useState(false);
  const game = useGame();
  const kudos = useKudos();
  const breaks = useBreaks({ from: today, to: today });

  useEffect(() => {
    let cancelled = false;
    load<{ reports: DailyReport[] }>(reportsUrl)
      .then((r) => !cancelled && setReports(r.reports))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [reportsUrl, live.reports]);

  if (!reports) return <Spinner />;

  const interns = profiles.filter((p) => p.status === "approved" && p.role === "intern");
  const todays = reports.filter((r) => r.report_date === today);
  const reported = new Set(todays.map((r) => r.user_id));
  const missing = interns.filter((p) => !reported.has(p.id));
  const blockers = todays.filter((r) => r.blockers);
  const rough = roughStreaks(reports, interns);
  // Today's reports with hours that don't add up (see lib/hours).
  const flagged = todays.map((r) => ({ r, flags: reportFlags(r, reports) })).filter((x) => x.flags.length);
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const popular = channels.filter((c) => !c.is_dm).slice(0, 4);
  const pct = interns.length ? (reported.size / interns.length) * 100 : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 pt-5 pb-8 sm:space-y-5 sm:px-8 sm:pt-8">
      <div>
        <p className="eyebrow">{formatDate(today)}</p>
        <h1 className="mt-1.5 text-[30px] leading-[1.05] font-bold tracking-[-0.04em] sm:text-[42px]">
          {greet}, <span className="serif-accent">{me.full_name.split(" ")[0]}.</span>
        </h1>
      </div>

      <EnableNotificationsCard />
      <InstallCard />

      <div className="grid gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-3">
        {/* Reports today */}
        <Link href="/hub/dashboard" className="card-dark group p-6 transition hover:ring-2 hover:ring-lime">
          <div className="flex items-start justify-between">
            <p className="text-xs font-semibold tracking-wide text-cream/50 uppercase">Reported today</p>
            <ArrowUpRight size={18} className="text-cream/40 transition group-hover:text-lime" />
          </div>
          <p className="mt-2 text-4xl font-bold tracking-tight">
            <span className="text-lime">{reported.size}</span>
            <span className="text-cream/40"> / {interns.length}</span>
          </p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-lime" style={{ width: `${pct}%` }} />
          </div>
          {missing.length > 0 ? (
            <div className="mt-4 flex items-center gap-2">
              <span className="flex -space-x-1.5">
                {missing.slice(0, 5).map((p) => <Avatar key={p.id} profile={p} size={24} className="ring-2 ring-ink" />)}
              </span>
              <span className="truncate text-xs text-cream/60">
                {missing.length} still to report{missing.length <= 2 ? `: ${missing.map((p) => p.full_name.split(" ")[0]).join(", ")}` : ""}
              </span>
            </div>
          ) : (
            interns.length > 0 && <p className="mt-4 text-xs font-semibold text-lime">Everyone has reported 🎉</p>
          )}
        </Link>

        {/* Needs attention */}
        <section className="card p-6">
          <p className="eyebrow">Needs your attention</p>
          {blockers.length === 0 && rough.length === 0 && flagged.length === 0 ? (
            <p className="mt-3 text-[15px] text-muted">No blockers, rough streaks or odd hours today. 👌</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {blockers.map((r) => {
                const p = profileMap.get(r.user_id);
                return (
                  <li key={r.id}>
                    <Link href={`/hub/interns/${r.user_id}`} className="flex items-start gap-2.5 rounded-2xl bg-orange-50 p-3 text-sm hover:bg-orange-100">
                      <OctagonAlert size={16} className="mt-0.5 shrink-0 text-orange-500" />
                      <span className="min-w-0">
                        <b>{p?.full_name ?? "Someone"}</b> is blocked:{" "}
                        <span className="line-clamp-2 text-muted">{r.blockers}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
              {flagged.map(({ r, flags }) => (
                <li key={`f-${r.id}`}>
                  <Link href={`/hub/interns/${r.user_id}`} className="flex items-start gap-2.5 rounded-2xl bg-red-50 p-3 text-sm hover:bg-red-100">
                    <TriangleAlert size={16} className="mt-0.5 shrink-0 text-red-600" />
                    <span className="min-w-0">
                      <b>{profileMap.get(r.user_id)?.full_name ?? "Someone"}</b>:{" "}
                      <span className="text-muted">{flags.map((f) => f.label).join(" · ")}</span>
                    </span>
                  </Link>
                </li>
              ))}
              {rough.map((p) => (
                <li key={p.id}>
                  <Link href={`/hub/interns/${p.id}`} className="flex items-start gap-2.5 rounded-2xl bg-amber-50 p-3 text-sm hover:bg-amber-100">
                    <HeartHandshake size={16} className="mt-0.5 shrink-0 text-amber-700" />
                    <span><b>{p.full_name}</b> has had 3 rough days in a row.</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Who's working */}
        <section className="card p-6 md:col-span-2 xl:col-span-1">
          <p className="eyebrow mb-2">Sprinting now</p>
          <SprintingNow limit={5} />
          {!!breaks?.length && (
            <>
              <p className="eyebrow mt-5 mb-2">Breaks today ({breaks.length})</p>
              <div className="scroll-thin max-h-72 overflow-y-auto"><BreakList breaks={breaks} showName /></div>
            </>
          )}
        </section>
      </div>

      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[1.2fr_1fr]">
        <section className="card min-w-0 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold tracking-tight">This week&apos;s top shippers</h2>
            <Link href="/hub/team" className="text-sm font-semibold underline decoration-lime decoration-2 underline-offset-4">Team</Link>
          </div>
          <div className="-mx-3 mt-2">{game ? <Leaderboard players={game.players} mode="week" limit={5} /> : <Spinner className="min-h-24" />}</div>
        </section>

        <section className="card min-w-0 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold tracking-tight">Latest kudos</h2>
            <button className="btn-outline btn-sm" onClick={() => setGiving(true)}><Heart size={14} /> Give kudos</button>
          </div>
          {kudos?.length ? (
            <div className="mt-3 space-y-2">{kudos.slice(0, 3).map((k) => <KudosCard key={k.id} k={k} compact />)}</div>
          ) : (
            <p className="mt-3 text-sm text-muted">No kudos yet. Recognise an intern who did great work!</p>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2">
            {popular.map((c) => (
              <Link key={c.id} href={`/hub/c/${c.id}`} className="flex min-h-11 items-center gap-2 rounded-2xl bg-cream-2 px-3 text-sm font-medium transition hover:bg-lime">
                <Hash size={15} className="text-muted" /> <span className="truncate">{c.name}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>

      {giving && <GiveKudosSheet onClose={() => setGiving(false)} />}
    </div>
  );
}
