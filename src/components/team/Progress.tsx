"use client";

import { Flame } from "lucide-react";
import Link from "next/link";
import { useHub } from "@/components/hub/HubContext";
import { Avatar } from "@/components/ui";
import { BADGES, levelFor } from "@/lib/gamify";
import { cn } from "@/lib/utils";
import type { PointsRow } from "@/lib/work";
import type { Player } from "./useGame";

/** Level, XP bar, streak and badges for one person. */
export function LevelCard({ player, title = "Your progress", dark = true }: { player: Player; title?: string; dark?: boolean }) {
  const lvl = levelFor(player.xp);
  return (
    <div className={cn("p-5", dark ? "card-dark" : "card")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className={cn("text-xs font-semibold uppercase", dark ? "text-cream/50" : "text-muted")}>{title}</p>
          <p className="mt-1 text-2xl font-bold tracking-tight">
            Level {lvl.level} · <span className={dark ? "text-lime" : ""}>{lvl.name}</span>
          </p>
        </div>
        <span
          className={cn("inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-bold",
            player.streak ? "bg-orange-500 text-white" : dark ? "bg-white/10 text-cream/60" : "bg-cream-2 text-muted")}
          title={`Best streak: ${player.best_streak} days`}
        >
          <Flame size={15} /> {player.streak} day{player.streak === 1 ? "" : "s"}
        </span>
      </div>
      <div className={cn("mt-4 h-2.5 overflow-hidden rounded-full", dark ? "bg-white/10" : "bg-cream-2")}>
        <div className={cn("h-full rounded-full", dark ? "bg-lime" : "bg-ink")} style={{ width: `${Math.max(3, lvl.progress * 100)}%` }} />
      </div>
      <p className={cn("mt-1.5 flex justify-between text-xs", dark ? "text-cream/60" : "text-muted")}>
        <span><b className={dark ? "text-cream" : "text-ink"}>{player.xp}</b> XP · {player.week_xp} this week</span>
        <span>{lvl.next ? `${lvl.next - player.xp} XP to level ${lvl.level + 1}` : "Max level"}</span>
      </p>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {BADGES.map((b) => {
          const has = player.badges.includes(b.id);
          return (
            <span key={b.id} title={`${b.name}: ${b.hint}${has ? " ✓" : ""}`}
              className={cn("grid h-9 w-9 place-items-center rounded-xl text-lg",
                has ? (dark ? "bg-white/15" : "bg-lime-soft") : dark ? "bg-white/5 opacity-40 grayscale" : "opacity-30 grayscale")}>
              {b.emoji}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Interns ranked by XP (this week or all time). */
export function Leaderboard({ players, mode, limit }: { players: Player[]; mode: "week" | "all"; limit?: number }) {
  const { profileMap, me } = useHub();
  const key = mode === "week" ? "week_xp" : "xp";
  const ranked = players
    .filter((p) => p.role === "intern")
    .sort((a, b) => b[key] - a[key] || b.xp - a.xp)
    .slice(0, limit);
  if (!ranked.length) return <p className="py-6 text-center text-sm text-muted">No interns yet.</p>;
  return (
    <ol className="divide-y divide-line">
      {ranked.map((p, i) => {
        const prof = profileMap.get(p.user_id);
        const lvl = levelFor(p.xp);
        return (
          <li key={p.user_id}>
            <Link href={`/hub/interns/${p.user_id}`}
              className={cn("flex items-center gap-3 px-3 py-2.5 transition hover:bg-cream-2/60", p.user_id === me.id && "bg-lime-soft/60")}>
              <span className={cn("grid h-7 w-7 shrink-0 place-items-center text-xs font-bold", i < 3 ? "text-xl" : "text-muted")}>
                {i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}
              </span>
              <Avatar profile={prof} size={34} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{prof?.full_name ?? "Someone"}{p.user_id === me.id ? " (you)" : ""}</span>
                <span className="block truncate text-xs text-muted">
                  Lv {lvl.level} {lvl.name}{p.streak ? ` · ${p.streak}-day streak` : ""}{p.badges.length ? ` · ${p.badges.length} badge${p.badges.length === 1 ? "" : "s"}` : ""}
                </span>
              </span>
              <span className="text-right">
                <span className="block text-sm font-bold tabular-nums">{p[key]}</span>
                <span className="block text-[10px] font-semibold text-muted uppercase">XP</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

/** Interns ranked by task points from codesprintlabs.com. People who never opened the hub are listed too. */
export function PointsBoard({ rows, mode }: { rows: PointsRow[]; mode: "week" | "all" }) {
  const week = mode === "week";
  const ranked = rows
    .map((r) => ({ ...r, score: week ? r.weekPoints : r.points, n: week ? r.weekTasks : r.tasks, place: week ? r.weekRank : r.rank }))
    .filter((r) => r.score > 0)
    .sort((a, b) => a.place - b.place || a.name.localeCompare(b.name));
  if (!ranked.length) {
    return <p className="px-4 py-6 text-center text-sm text-muted">{week ? "No tasks approved this week yet." : "No task points yet."}</p>;
  }
  return (
    <ol className="divide-y divide-line">
      {ranked.map((r) => {
        const cls = cn("flex items-center gap-3 px-3 py-2.5", r.me && "bg-lime-soft/60");
        const row = (
          <>
            <span className={cn("grid h-7 w-7 shrink-0 place-items-center text-xs font-bold", r.place <= 3 ? "text-xl" : "text-muted")}>
              {["🥇", "🥈", "🥉"][r.place - 1] ?? r.place}
            </span>
            <Avatar profile={{ full_name: r.name, avatar_color: r.color ?? "#6a45f5" }} size={34} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{r.name}{r.me ? " (you)" : ""}</span>
              <span className="block truncate text-xs text-muted">{r.n} task{r.n === 1 ? "" : "s"} approved</span>
            </span>
            <span className="text-right">
              <span className="block text-sm font-bold tabular-nums">{r.score}</span>
              <span className="block text-[10px] font-semibold text-muted uppercase">Points</span>
            </span>
          </>
        );
        return (
          <li key={r.id}>
            {r.hubId ? (
              <Link href={`/hub/interns/${r.hubId}`} className={cn(cls, "transition hover:bg-cream-2/60")}>{row}</Link>
            ) : (
              <div className={cls}>{row}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
