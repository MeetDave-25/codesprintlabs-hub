"use client";

import { useEffect, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { api, cached, isFresh, load } from "@/lib/api-client";
import type { PlayerStats } from "@/lib/gamify";
import type { Kudos } from "@/lib/types";
import type { PointsRow } from "@/lib/work";

export type Player = PlayerStats & { role: string };
export interface Game {
  players: Player[];
  shipper: { user_id: string; xp: number } | null;
  week_start: string | null;
}

/**
 * XP, streaks, badges and the leaderboard: re-fetched when a report or kudos arrives. Sprints start, pause
 * and stop all day and only count with that day's report, so they wait for the next time a page opens.
 */
export function useGame() {
  const { live } = useHub();
  const [game, setGame] = useState<Game | null>(() => cached<Game>("/api/gamification") ?? null);
  useEffect(() => {
    let cancelled = false;
    load<Game>("/api/gamification").then((g) => !cancelled && setGame(g)).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [live.xp]);
  return game;
}

/** Task points from codesprintlabs.com. "error" when they can't be loaded. Checked again on coming back to the hub, at most once in 5 minutes. */
export function usePoints() {
  const [points, setPoints] = useState<PointsRow[] | "error" | null>(() => cached<{ points: PointsRow[] }>("/api/points")?.points ?? null);
  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      if (document.visibilityState !== "visible" || isFresh("/api/points", 5 * 60_000)) return;
      api<{ points: PointsRow[] }>("/api/points")
        .then((r) => !cancelled && setPoints(r.points))
        .catch(() => !cancelled && setPoints((p) => p ?? "error"));
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return points;
}

/** Kudos wall (or one person's kudos), live. */
export function useKudos(userId?: string) {
  const { live } = useHub();
  const url = `/api/kudos${userId ? `?user=${userId}` : ""}`;
  const [kudos, setKudos] = useState<Kudos[] | null>(() => cached<{ kudos: Kudos[] }>(url)?.kudos ?? null);
  useEffect(() => {
    let cancelled = false;
    load<{ kudos: Kudos[] }>(url)
      .then((r) => !cancelled && setKudos(r.kudos))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [url, live.kudos]);
  return kudos;
}
