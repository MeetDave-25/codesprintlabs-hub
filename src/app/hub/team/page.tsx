"use client";

import { Heart, Zap } from "lucide-react";
import { useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { SprintingNow, useSprint } from "@/components/sprint/Sprint";
import { GiveKudosSheet, KudosCard } from "@/components/team/Kudos";
import { Leaderboard, LevelCard, PointsBoard } from "@/components/team/Progress";
import { useGame, useKudos, usePoints } from "@/components/team/useGame";
import { Avatar, PageHeader, Segmented, Spinner } from "@/components/ui";
import { BADGES, levelFor, XP, XP_RULES } from "@/lib/gamify";

export default function TeamPage() {
  const { me, profileMap, isStaff } = useHub();
  const { live, openSheet } = useSprint();
  const game = useGame();
  const kudos = useKudos();
  const points = usePoints();
  const [board, setBoard] = useState<"points" | "xp">("points");
  const [mode, setMode] = useState<"week" | "all">("all");
  const [giving, setGiving] = useState(false);

  if (!game) return <Spinner />;
  const mine = game.players.find((p) => p.user_id === me.id);
  const shipper = game.shipper ? profileMap.get(game.shipper.user_id) : null;
  const shipperStats = game.shipper ? game.players.find((p) => p.user_id === game.shipper!.user_id) : null;

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        eyebrow="Team"
        title={<>Ship together, <em>level up.</em></>}
        subtitle="XP, streaks and badges come from your daily reports, focus sprints and kudos."
        actions={
          <button className="btn-primary" onClick={() => setGiving(true)}>
            <Heart size={16} /> Give kudos
          </button>
        }
      />

      <div className="grid gap-6 px-4 pb-8 sm:px-8 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-6">
          {shipper && shipperStats && (
            <section className="lime-glow relative overflow-hidden rounded-[32px] bg-ink p-6 text-cream">
              <p className="text-xs font-semibold tracking-wider text-lime uppercase">🏆 Shipper of the week</p>
              <div className="mt-4 flex items-center gap-4">
                <Avatar profile={shipper} size={64} className="ring-4 ring-lime" />
                <div className="min-w-0">
                  <p className="truncate text-2xl font-bold tracking-tight">{shipper.full_name}</p>
                  <p className="text-sm text-cream/60">
                    {game.shipper!.xp} XP last week · Level {levelFor(shipperStats.xp).level} {levelFor(shipperStats.xp).name}
                    {shipperStats.streak ? ` · 🔥 ${shipperStats.streak}-day streak` : ""}
                  </p>
                </div>
              </div>
            </section>
          )}

          {mine && !isStaff && <LevelCard player={mine} />}

          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
              <h2 className="text-lg font-bold tracking-tight">Leaderboard</h2>
              <Segmented options={[{ value: "week", label: "This week" }, { value: "all", label: "All time" }]} value={mode} onChange={setMode} />
            </div>
            <div className="space-y-2 border-b border-line px-4 py-3">
              <Segmented options={[{ value: "points", label: "Task points" }, { value: "xp", label: "XP" }]} value={board} onChange={setBoard} className="w-fit" />
              <p className="text-xs text-muted">
                {board === "points" ? "Marks from your approved tasks on codesprintlabs.com." : "From daily reports, focus sprints and kudos in the hub."}
              </p>
            </div>
            {board === "xp" ? (
              <Leaderboard players={game.players} mode={mode} />
            ) : points === null ? (
              <Spinner className="min-h-24" />
            ) : points === "error" ? (
              <p className="px-4 py-6 text-center text-sm text-muted">Couldn&apos;t load the points. Please open this page again in a moment.</p>
            ) : (
              <PointsBoard rows={points} mode={mode} />
            )}
          </section>

          <section>
            <h2 className="eyebrow mb-3">Badges</h2>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {BADGES.map((b) => {
                const has = mine?.badges.includes(b.id);
                const count = game.players.filter((p) => p.badges.includes(b.id)).length;
                return (
                  <div key={b.id} className={has ? "card flex items-center gap-3 border-lime p-3.5" : "card flex items-center gap-3 p-3.5"}>
                    <span className={has ? "grid h-11 w-11 place-items-center rounded-2xl bg-lime text-2xl" : "grid h-11 w-11 place-items-center rounded-2xl bg-cream-2 text-2xl opacity-50 grayscale"}>
                      {b.emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{b.name}{has ? " ✓" : ""}</span>
                      <span className="block text-xs text-muted">{b.hint} · {count} earned</span>
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 rounded-3xl border border-dashed border-line-strong p-4 text-sm">
              <p className="font-semibold">How to earn XP</p>
              <ul className="mt-1.5 grid gap-x-6 gap-y-1 text-muted sm:grid-cols-2">
                {XP_RULES.map((r) => (
                  <li key={r.label} className="flex justify-between gap-3"><span>{r.label}</span><b className="text-ink">{r.xp}</b></li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted">
                Reports need at least half an hour of work. Sprints need the hub open and that day&apos;s report sent (max {XP.maxSprints} XP a day). Tasks repeated from an earlier report, or only a word or two long, don&apos;t count. Tasks reviewed on codesprintlabs.com earn points there.
              </p>
            </div>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-bold tracking-tight">
                {live.length > 0 && <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />}
                Sprinting now
              </h2>
              {!isStaff && <button className="btn-outline btn-sm" onClick={openSheet}><Zap size={14} /> Focus</button>}
            </div>
            <SprintingNow />
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="eyebrow">Kudos wall</h2>
              <button className="text-sm font-semibold underline underline-offset-2" onClick={() => setGiving(true)}>Give kudos</button>
            </div>
            {!kudos ? (
              <Spinner className="min-h-24" />
            ) : kudos.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-line-strong p-6 text-center">
                <p className="text-3xl">🙌</p>
                <p className="mt-2 text-sm text-muted">No kudos yet. Thank someone who helped you this week!</p>
              </div>
            ) : (
              <div className="space-y-2">
                {kudos.map((k) => <KudosCard key={k.id} k={k} />)}
              </div>
            )}
          </section>
        </aside>
      </div>

      {giving && <GiveKudosSheet onClose={() => setGiving(false)} />}
    </div>
  );
}
