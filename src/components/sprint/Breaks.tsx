"use client";

import { Coffee } from "lucide-react";
import { useEffect, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { load } from "@/lib/api-client";
import type { SprintBreak } from "@/lib/types";
import { formatDate, localDate } from "@/lib/utils";
import { minutesLabel } from "./Sprint";

const time = (ts: string) => new Date(ts).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

/** Sprint breaks and their reasons, kept live. `user` limits it to one person. */
export function useBreaks({ from, to, user }: { from: string; to: string; user?: string }) {
  const { live } = useHub();
  const [breaks, setBreaks] = useState<SprintBreak[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    load<{ breaks: SprintBreak[] }>(`/api/sprints/break?from=${from}&to=${to}${user ? `&user=${user}` : ""}`)
      .then((r) => !cancelled && setBreaks(r.breaks))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [from, to, user, live.sprints]);
  return breaks;
}

export function BreakList({ breaks, showName }: { breaks: SprintBreak[]; showName?: boolean }) {
  const { profileMap } = useHub();
  const today = localDate();
  return (
    <ul className="space-y-2">
      {breaks.map((b) => {
        const day = localDate(new Date(b.started_at));
        const mins = b.ended_at ? Math.max(1, Math.round((Date.parse(b.ended_at) - Date.parse(b.started_at)) / 60_000)) : 0;
        return (
          <li key={b.id} className="flex items-start gap-2.5 rounded-2xl bg-cream-2/70 p-3 text-sm">
            <Coffee size={16} className="mt-0.5 shrink-0 text-muted" />
            <span className="min-w-0">
              {showName && <b className="block truncate">{profileMap.get(b.user_id)?.full_name ?? "Someone"}</b>}
              <span className="block break-words">{b.reason}</span>
              <span className="block text-xs text-muted">
                {day !== today && `${formatDate(day)} · `}
                {!b.ended_at ? `Since ${time(b.started_at)} · on a break now`
                  : b.came_back ? `${time(b.started_at)} · ${minutesLabel(mins)} break`
                  : `${time(b.started_at)} · ended the sprint`}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
