"use client";

import { useEffect, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { api, cached } from "@/lib/api-client";
import type { PlayerStats } from "@/lib/gamify";
import type { Kudos } from "@/lib/types";

export type Player = PlayerStats & { role: string };
export interface Game {
  players: Player[];
  shipper: { user_id: string; xp: number } | null;
  week_start: string | null;
}

/** XP, streaks, badges and the leaderboard: re-fetched whenever anything that earns XP changes. */
export function useGame() {
  const { live } = useHub();
  const [game, setGame] = useState<Game | null>(() => cached<Game>("/api/gamification") ?? null);
  useEffect(() => {
    let cancelled = false;
    api<Game>("/api/gamification").then((g) => !cancelled && setGame(g)).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [live.reports, live.tasks, live.sprints, live.kudos]);
  return game;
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
