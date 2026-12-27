"use client";

import { useEffect, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { api, cached } from "@/lib/api-client";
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
    api<Game>("/api/gamification").then((g) => !cancelled && setGame(g)).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [live.reports, live.kudos]);
  return game;
}

/** Task points from codesprintlabs.com. "error" when they can't be loaded. Fresh each time the hub is opened again. */
export function usePoints() {
  const [points, setPoints] = useState<PointsRow[] | "error" | null>(() => cached<{ points: PointsRow[] }>("/api/points")?.points ?? null);
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      api<{ points: PointsRow[] }>("/api/points")
        .then((r) => !cancelled && setPoints(r.points))
        .catch(() => !cancelled && setPoints((p) => p ?? "error"));
    };
    load();
    document.addEventListener("visibilitychange", load);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", load);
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
    api<{ kudos: Kudos[] }>(url)
      .then((r) => !cancelled && setKudos(r.kudos))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [url, live.kudos]);
  return kudos;
}
