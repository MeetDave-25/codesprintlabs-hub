"use client";

import { ArrowUpRight, Check, Flame, Hash, Heart, KanbanSquare, Timer, Zap } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { StaffHome } from "@/components/hub/StaffHome";
import { InstallCard } from "@/components/hub/InstallApp";
import { EnableNotificationsCard } from "@/components/hub/NotificationSettings";
import { clock, minutesLabel, remaining, useSprint } from "@/components/sprint/Sprint";
import { GiveKudosSheet, KudosCard } from "@/components/team/Kudos";
import { Leaderboard, LevelCard } from "@/components/team/Progress";
import { useGame, useKudos } from "@/components/team/useGame";
import { WorkHomeCard } from "@/components/work/WorkHomeCard";
import { PriorityBadge, Spinner, STATUS_META } from "@/components/ui";
import { levelFor } from "@/lib/gamify";
import { cached, load } from "@/lib/api-client";
import type { DailyReport, Task } from "@/lib/types";
import { addDays, cn, formatDate, localDate } from "@/lib/utils";

/** Consecutive days with a report, counting back from today (or yesterday if today isn't in yet). */
function streak(reports: DailyReport[], today: string): number {
  const days = new Set(reports.map((r) => r.report_date));
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export default function HomePage() {
  const { isStaff } = useHub();
  return isStaff ? <StaffHome /> : <InternHome />;
}

function InternHome() {
  const { me, channels, live } = useHub();
  const today = localDate();
  const reportsUrl = `/api/reports?user=${me.id}&from=${addDays(today, -60)}`;
  const [reports, setReports] = useState<DailyReport[] | null>(() => cached<{ reports: DailyReport[] }>(reportsUrl)?.reports ?? null);
  const [totalHours, setTotalHours] = useState(() => cached<{ total_hours?: number }>(reportsUrl)?.total_hours);
  const [tasks, setTasks] = useState<Task[] | null>(
    () => cached<{ tasks: Task[] }>("/api/tasks")?.tasks.filter((t) => t.assignee_id === me.id) ?? null,
  );
  const [giving, setGiving] = useState(false);
  const game = useGame();
  const kudos = useKudos();
  const sprint = useSprint();

  useEffect(() => {
    load<{ reports: DailyReport[]; total_hours: number }>(reportsUrl).then((r) => {
      setReports(r.reports);
      setTotalHours(r.total_hours);
    });
  }, [reportsUrl, live.reports]);
  useEffect(() => {
    load<{ tasks: Task[] }>("/api/tasks").then((r) => setTasks(r.tasks.filter((t) => t.assignee_id === me.id)));
  }, [me.id, live.tasks]);

  if (!reports || !tasks) return <Spinner />;

  const todayReport = reports.find((r) => r.report_date === today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const weekHours = reports.filter((r) => r.report_date >= week[0]).reduce((s, r) => s + r.hours, 0);
  const open = tasks.filter((t) => t.status === "todo" || t.status === "in_progress");
  const doneCount = tasks.filter((t) => t.status === "done").length;
  const days = streak(reports, today);
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const popular = channels.filter((c) => !c.is_dm).slice(0, 4);
  const mine = game?.players.find((p) => p.user_id === me.id);
  const maxH = Math.max(8, ...week.map((d) => reports.find((r) => r.report_date === d)?.hours ?? 0));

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
      <WorkHomeCard />

      <div className="grid gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-3">
        {/* Today's report — the primary action */}
        <section className={cn("relative overflow-hidden rounded-[28px] p-6", todayReport ? "card" : "bg-lime")}>
          <p className={cn("eyebrow", !todayReport && "text-ink/60")}>Today&apos;s report</p>
          {todayReport ? (
            <>
              <p className="mt-3 flex items-center gap-2 text-2xl font-bold tracking-tight">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-lime"><Check size={16} strokeWidth={3} /></span>
                Submitted
              </p>
              <p className="mt-1 text-sm text-muted">
                {todayReport.hours} h · {todayReport.completed.length} completed · {todayReport.removed.length} removed
              </p>
              <Link href="/hub/reports" className="btn-outline btn-sm mt-5">View reports</Link>
            </>
          ) : (
            <>
              <p className="mt-3 text-[26px] leading-tight font-bold tracking-[-0.03em]">
                What did you <span className="serif-accent">ship</span> today?
              </p>
              <Link href="/hub/reports" className="btn-primary mt-5 pr-2 pl-5">
                Submit report
                <span className="grid h-8 w-8 place-items-center rounded-full bg-lime text-ink"><ArrowUpRight size={17} /></span>
              </Link>
            </>
          )}
        </section>

        {/* Phones: the numbers as a compact 2×2 grid of tiles (desktop shows full cards below) */}
        <div className="grid grid-cols-2 gap-3 md:hidden">
          <Link href="/hub/reports" className="card-dark flex min-h-32 flex-col justify-between p-4 active:scale-[0.98]">
            <p className="text-[11px] font-semibold tracking-wide text-cream/50 uppercase">Hours · 7 days</p>
            <div>
              <p className="text-3xl font-bold tracking-tight">{weekHours.toFixed(1)}</p>
              <p className="text-[12px] font-semibold text-lime">Total: {totalHours?.toFixed(1) ?? "—"} h</p>
            </div>
            <div className="flex h-7 items-end gap-1" aria-hidden>
              {week.map((d) => {
                const h = reports.find((r) => r.report_date === d)?.hours ?? 0;
                return <span key={d} className={cn("flex-1 rounded-sm", d === today ? "bg-lime" : "bg-lime/60")} style={{ height: `${Math.max(12, (h / maxH) * 100)}%`, opacity: h ? 1 : 0.2 }} />;
              })}
            </div>
          </Link>
          <Link href="/hub/team" className="card flex min-h-32 flex-col justify-between p-4 active:scale-[0.98]">
            <p className="flex items-center justify-between text-[11px] font-semibold tracking-wide text-muted uppercase">
              Level
              <span className={cn("inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] normal-case", days ? "bg-orange-500 text-white" : "bg-cream-2")}>
                <Flame size={11} /> {days}
              </span>
            </p>
            <p className="text-xl leading-tight font-bold tracking-tight">{mine ? `${levelFor(mine.xp).level} · ${levelFor(mine.xp).name}` : "—"}</p>
            <div>
              <div className="h-1.5 overflow-hidden rounded-full bg-cream-2">
                <div className="h-full rounded-full bg-ink" style={{ width: `${mine ? Math.max(4, levelFor(mine.xp).progress * 100) : 0}%` }} />
              </div>
              <p className="mt-1 text-[11px] text-muted">{mine ? `${mine.xp} XP · ${mine.badges.length} badge${mine.badges.length === 1 ? "" : "s"}` : ""}</p>
            </div>
          </Link>
          <button onClick={sprint.openSheet} className={cn("flex min-h-32 flex-col justify-between rounded-3xl p-4 text-left active:scale-[0.98]", sprint.mine ? "bg-lime" : "card")}>
            <p className={cn("flex items-center gap-1 text-[11px] font-semibold tracking-wide uppercase", sprint.mine ? "text-ink/60" : "text-muted")}>
              <Timer size={12} /> {sprint.mine ? (sprint.mine.paused_at ? "On a break" : "Sprinting") : "Focus"}
            </p>
            <p className="text-2xl font-bold tracking-tight tabular-nums">
              {sprint.mine ? clock(remaining(sprint.mine, sprint.now)) : minutesLabel(sprint.tracked.minutes)}
            </p>
            <p className={cn("text-[12px] font-semibold", sprint.mine ? "text-ink/70" : "text-ink")}>
              {sprint.mine ? (sprint.mine.paused_at ? "Tap to continue" : "Tap to open timer") : <span className="inline-flex items-center gap-1"><Zap size={12} /> Start a sprint</span>}
            </p>
          </button>
          <Link href="/hub/tasks" className="card flex min-h-32 flex-col justify-between p-4 active:scale-[0.98]">
            <p className="flex items-center gap-1 text-[11px] font-semibold tracking-wide text-muted uppercase"><KanbanSquare size={12} /> Open tasks</p>
            <p className="text-3xl font-bold tracking-tight">{open.length}</p>
            <p className="text-[12px] text-muted">{doneCount} done</p>
          </Link>
        </div>

        {/* Hours + streak */}
        <section className="card-dark hidden p-6 md:block">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold tracking-wide text-cream/50 uppercase">Hours · last 7 days</p>
              <p className="mt-2 text-4xl font-bold tracking-tight">{weekHours.toFixed(1)}</p>
              <p className="mt-1 text-sm font-semibold text-lime">Total: {totalHours?.toFixed(1) ?? "—"} h</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold">
              <Flame size={15} className="text-orange-400" /> {days}-day streak
            </span>
          </div>
          <div className="mt-5 flex items-end gap-2" aria-label="Hours per day, last 7 days">
            {week.map((d) => {
              const h = reports.find((r) => r.report_date === d)?.hours ?? 0;
              return (
                <div key={d} className="flex flex-1 flex-col items-center gap-1.5" title={`${formatDate(d)}: ${h} h`}>
                  <div className="flex h-20 w-full items-end">
                    <div className={cn("w-full rounded-lg", d === today ? "bg-lime" : "bg-lime/70")}
                      style={{ height: `${Math.max(6, (h / maxH) * 80)}px`, opacity: h ? 1 : 0.15 }} />
                  </div>
                  <span className={cn("text-[11px]", d === today ? "font-semibold text-lime" : "text-cream/45")}>
                    {new Date(d + "T00:00").toLocaleDateString(undefined, { weekday: "narrow" })}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Tasks summary */}
        <section className="card hidden p-6 md:col-span-2 md:block xl:col-span-1">
          <div className="flex items-start justify-between">
            <div>
              <p className="eyebrow">Open tasks</p>
              <p className="mt-2 text-4xl font-bold tracking-tight">{open.length}</p>
            </div>
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-lime"><KanbanSquare size={20} /></span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-sm">
            {(["todo", "in_progress", "done"] as const).map((s) => (
              <div key={s} className="rounded-2xl bg-cream-2 px-2 py-3">
                <div className="text-lg font-bold">{s === "done" ? doneCount : tasks.filter((t) => t.status === s).length}</div>
                <div className="text-xs text-muted">{STATUS_META[s].label}</div>
              </div>
            ))}
          </div>
          <Link href="/hub/tasks" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold underline decoration-lime decoration-2 underline-offset-4">
            Open task board
          </Link>
        </section>
      </div>

      <div className="grid gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-3">
        <div className="hidden md:block">{mine ? <LevelCard player={mine} dark={false} /> : <div className="card min-h-40" />}</div>

        {/* Focus sprint */}
        <section className={cn("hidden rounded-[28px] p-6 md:block", sprint.mine ? "bg-lime" : "card")}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className={cn("eyebrow", sprint.mine && "text-ink/60")}>{sprint.mine ? (sprint.mine.paused_at ? "On a break" : "Sprinting") : "Focus sprint"}</p>
              {sprint.mine ? (
                <p className="mt-2 text-4xl font-bold tracking-tight tabular-nums">{clock(remaining(sprint.mine, sprint.now))}</p>
              ) : (
                <p className="mt-2 text-[22px] leading-tight font-bold tracking-tight">
                  Heads-down for <span className="serif-accent">25 minutes?</span>
                </p>
              )}
            </div>
            <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-2xl", sprint.mine ? "bg-ink text-lime" : "bg-lime")}>
              <Timer size={20} />
            </span>
          </div>
          <p className={cn("mt-2 text-sm", sprint.mine ? "text-ink/70" : "text-muted")}>
            {sprint.mine?.label ? `“${sprint.mine.label}” · ` : ""}Today: {minutesLabel(sprint.tracked.minutes)} focused
            {sprint.live.length > (sprint.mine ? 1 : 0) ? ` · ${sprint.live.length - (sprint.mine ? 1 : 0)} teammate${sprint.live.length - (sprint.mine ? 1 : 0) === 1 ? "" : "s"} sprinting` : ""}
          </p>
          <button className={cn("btn-sm mt-4", sprint.mine ? "btn-outline border-ink" : "btn-primary")} onClick={sprint.openSheet}>
            <Zap size={14} /> {sprint.mine ? (sprint.mine.paused_at ? "Continue sprint" : "Open timer") : "Start a sprint"}
          </button>
        </section>

        {/* Team snapshot */}
        <section className="card min-w-0 p-5 md:col-span-2 xl:col-span-1">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold tracking-tight">This week&apos;s top shippers</h2>
            <Link href="/hub/team" className="text-sm font-semibold underline decoration-lime decoration-2 underline-offset-4">Team</Link>
          </div>
          <div className="-mx-3 mt-2">{game ? <Leaderboard players={game.players} mode="week" limit={3} /> : <Spinner className="min-h-24" />}</div>
          {kudos?.[0] && <div className="mt-3"><KudosCard k={kudos[0]} compact /></div>}
          <button className="btn-outline btn-sm mt-3 w-full" onClick={() => setGiving(true)}><Heart size={14} /> Give kudos</button>
        </section>
      </div>

      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-5 sm:p-6">
          <h2 className="text-lg font-bold tracking-tight">Your open tasks</h2>
          {open.length === 0 ? (
            <p className="mt-3 text-sm text-muted">Nothing assigned right now. 🎉</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {open.slice(0, 6).map((t) => (
                <li key={t.id} className="flex min-h-12 items-center gap-3 py-2">
                  <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", STATUS_META[t.status].dot)} />
                  <span className="min-w-0 flex-1 truncate text-[15px]">{t.title}</span>
                  {t.due_date && (
                    <span className={cn("hidden text-xs sm:inline", t.due_date < today ? "font-semibold text-red-600" : "text-muted")}>
                      {formatDate(t.due_date)}
                    </span>
                  )}
                  <PriorityBadge priority={t.priority} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5 sm:p-6">
          <h2 className="text-lg font-bold tracking-tight">Jump into chat</h2>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {popular.map((c) => (
              <Link key={c.id} href={`/hub/c/${c.id}`} className="flex min-h-12 items-center gap-2 rounded-2xl bg-cream-2 px-3 text-sm font-medium transition hover:bg-lime">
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
