"use client";

import { Square, Timer, Zap } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { chime } from "@/components/hub/NotificationCenter";
import { Alert, Avatar, Sheet } from "@/components/ui";
import { api } from "@/lib/api-client";
import { SPRINT_PRESETS } from "@/lib/gamify";
import type { Sprint } from "@/lib/types";
import { cn } from "@/lib/utils";

interface SprintState {
  live: Sprint[];
  mine: Sprint | null;
  tracked: { minutes: number; labels: string[]; count: number };
  /** Server clock, ticking every second while anyone is sprinting. */
  now: number;
  /** With `taskId` the minutes also count toward that task (and finishing it stops the timer). */
  start: (minutes: number, label: string, taskId?: string) => Promise<void>;
  stop: () => Promise<void>;
  openSheet: () => void;
}

const Ctx = createContext<SprintState | null>(null);

export function useSprint() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useSprint must be used inside <SprintProvider>");
  return ctx;
}

const endsAt = (s: Sprint) => new Date(s.started_at).getTime() + s.planned_minutes * 60_000;

export function remaining(s: Sprint, now: number) {
  return Math.max(0, Math.round((endsAt(s) - now) / 1000));
}

export function clock(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export const minutesLabel = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60 ? `${m % 60}m` : ""}`.trim() : `${m}m`);

/** Focus sprints: shared state for the timer sheet, header pill, "Sprinting now" lists and the report form. */
export function SprintProvider({ children }: { children: React.ReactNode }) {
  const { live: versions, me } = useHub();
  const [live, setLive] = useState<Sprint[]>([]);
  const [tracked, setTracked] = useState({ minutes: 0, labels: [] as string[], count: 0 });
  const [skew, setSkew] = useState(0); // server clock − this device's clock
  const [now, setNow] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [finished, setFinished] = useState<Sprint | null>(null);
  const announced = useRef<string | null>(null);

  const refresh = useCallback(
    () =>
      api<{ live: Sprint[]; tracked: SprintState["tracked"]; now: string }>("/api/sprints").then((r) => {
        setLive(r.live);
        setTracked(r.tracked);
        setSkew(new Date(r.now).getTime() - Date.now());
      }),
    [],
  );

  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh, versions.sprints]);

  const mine = live.find((s) => s.user_id === me.id) ?? null;

  // Tick once a second while anyone is sprinting.
  useEffect(() => {
    const tick = () => setNow(Date.now() + skew);
    const first = setTimeout(tick, 0);
    const t = live.length ? setInterval(tick, 1000) : undefined;
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [live.length, skew]);

  // My sprint ran out: chime, celebrate, and let the server close it.
  useEffect(() => {
    if (!mine || !now || remaining(mine, now) > 0 || announced.current === mine.id) return;
    announced.current = mine.id;
    chime();
    queueMicrotask(() => {
      setFinished(mine);
      setSheet(true);
    });
    refresh().catch(() => {});
  }, [mine, now, refresh]);

  const start = useCallback(
    async (minutes: number, label: string, taskId?: string) => {
      const { sprint } = await api<{ sprint: Sprint }>("/api/sprints", { body: { minutes, label, task_id: taskId ?? null } });
      setFinished(null);
      setLive((prev) => [...prev.filter((s) => s.user_id !== me.id), sprint]);
      refresh().catch(() => {});
    },
    [me.id, refresh],
  );

  const stop = useCallback(async () => {
    await api("/api/sprints/current", { method: "DELETE" });
    setLive((prev) => prev.filter((s) => s.user_id !== me.id));
    refresh().catch(() => {});
  }, [me.id, refresh]);

  const value: SprintState = { live, mine, tracked, now, start, stop, openSheet: () => setSheet(true) };
  return (
    <Ctx.Provider value={value}>
      {children}
      {sheet && (
        <SprintSheet
          finished={finished}
          onClose={() => {
            setSheet(false);
            setFinished(null);
          }}
        />
      )}
    </Ctx.Provider>
  );
}

/** Start / watch / stop my focus sprint. */
function SprintSheet({ finished, onClose }: { finished: Sprint | null; onClose: () => void }) {
  const { mine, tracked, now, start, stop } = useSprint();
  const [minutes, setMinutes] = useState<number>(SPRINT_PRESETS[0]);
  const [label, setLabel] = useState(finished?.label ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const left = mine ? remaining(mine, now) : 0;
  const total = mine ? mine.planned_minutes * 60 : 1;
  const pct = mine ? 1 - left / total : 0;
  const R = 88;
  const C = 2 * Math.PI * R;

  return (
    <Sheet open onClose={onClose} title={mine ? "Sprinting" : finished ? "Sprint complete" : "Focus sprint"}>
      {mine ? (
        <div className="flex flex-col items-center text-center">
          <div className="relative my-2 grid place-items-center">
            <svg width="210" height="210" viewBox="0 0 210 210" className="-rotate-90" aria-hidden>
              <circle cx="105" cy="105" r={R} fill="none" stroke="var(--color-cream-2)" strokeWidth="14" />
              <circle
                cx="105" cy="105" r={R} fill="none" stroke="var(--color-ink)" strokeWidth="14" strokeLinecap="round"
                strokeDasharray={C} strokeDashoffset={C * (1 - pct)} style={{ transition: "stroke-dashoffset 1s linear" }}
              />
            </svg>
            <div className="absolute inset-0 grid place-items-center">
              <div>
                <p className="text-5xl font-bold tracking-tight tabular-nums" role="timer" aria-live="off">{clock(left)}</p>
                <p className="mt-1 text-xs font-semibold tracking-wide text-muted uppercase">of {mine.planned_minutes} min</p>
              </div>
            </div>
          </div>
          {mine.label && <p className="max-w-xs text-[15px] font-semibold">“{mine.label}”</p>}
          <p className="mt-1 max-w-xs text-sm text-muted">Notifications can wait. The team can see you&apos;re heads-down.</p>
          {error && <Alert tone="error" className="mt-3 w-full">{error}</Alert>}
          <button className="btn-outline mt-5 w-full" disabled={busy} onClick={() => run(stop)}>
            <Square size={15} /> Stop early (minutes so far still count)
          </button>
        </div>
      ) : (
        <div>
          {finished && (
            <div className="mb-5 rounded-3xl bg-lime p-5 text-center">
              <p className="text-4xl">🎉</p>
              <p className="mt-1 text-lg font-bold tracking-tight">{finished.planned_minutes} minutes of focus!</p>
              <p className="text-sm text-ink/70">Take a 5-minute break, then go again.</p>
            </div>
          )}
          <label className="label" htmlFor="sprint-label">What are you working on?</label>
          <input
            id="sprint-label" className="input" maxLength={120} placeholder="e.g. Login page API" value={label}
            onChange={(e) => setLabel(e.target.value)} list="sprint-labels"
          />
          {tracked.labels.length > 0 && (
            <datalist id="sprint-labels">
              {tracked.labels.map((l) => <option key={l} value={l} />)}
            </datalist>
          )}
          <p className="label mt-4">How long?</p>
          <div className="grid grid-cols-3 gap-2">
            {SPRINT_PRESETS.map((m) => (
              <button
                key={m}
                onClick={() => setMinutes(m)}
                className={cn(
                  "rounded-2xl border py-3 text-center transition",
                  minutes === m ? "border-ink bg-ink text-lime" : "border-line bg-paper hover:border-line-strong",
                )}
              >
                <span className="block text-xl font-bold tabular-nums">{m}</span>
                <span className="text-xs opacity-70">min</span>
              </button>
            ))}
          </div>
          {error && <Alert tone="error" className="mt-3">{error}</Alert>}
          <button className="btn-primary mt-5 w-full" disabled={busy} onClick={() => run(() => start(minutes, label))}>
            <Zap size={16} /> Start {minutes}-minute sprint
          </button>
          <p className="mt-3 text-center text-xs text-muted">
            Today: <b className="text-ink">{minutesLabel(tracked.minutes)}</b> focused in {tracked.count} sprint{tracked.count === 1 ? "" : "s"}.
            Tracked time can fill in your daily report&apos;s hours.
          </p>
        </div>
      )}
    </Sheet>
  );
}

/** Compact header button: countdown while sprinting, "Focus" otherwise. */
export function SprintPill({ dark, className }: { dark?: boolean; className?: string }) {
  const { mine, now, openSheet } = useSprint();
  const running = !!mine;
  return (
    <button
      onClick={openSheet}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-bold transition active:scale-95",
        running ? "bg-lime text-ink" : dark ? "bg-white/5 text-cream/80 hover:bg-white/10 hover:text-lime" : "border border-line bg-paper hover:border-line-strong",
        className,
      )}
      aria-label={running ? "Sprint running: open timer" : "Start a focus sprint"}
    >
      {running ? <Timer size={15} className="animate-pulse" /> : <Zap size={15} />}
      <span className="tabular-nums">{running ? clock(remaining(mine, now)) : "Focus"}</span>
    </button>
  );
}

/** Who's heads-down right now. */
export function SprintingNow({ dark, limit = 8 }: { dark?: boolean; limit?: number }) {
  const { live, now } = useSprint();
  const { profileMap, me } = useHub();
  if (!live.length) return dark ? null : <p className="text-sm text-muted">Nobody is sprinting right now. Be the first ⚡</p>;
  return (
    <ul className="space-y-1">
      {live.slice(0, limit).map((s) => {
        const p = profileMap.get(s.user_id);
        return (
          <li key={s.id} className={cn("flex items-center gap-2.5 rounded-xl px-2 py-1.5", dark ? "text-cream/80" : "")}>
            <Avatar profile={p} size={dark ? 22 : 32} />
            <span className="min-w-0 flex-1">
              <span className={cn("block truncate font-semibold", dark ? "text-[13px]" : "text-sm")}>
                {s.user_id === me.id ? "You" : p?.full_name ?? "Someone"}
              </span>
              {s.label && <span className={cn("block truncate text-xs", dark ? "text-cream/50" : "text-muted")}>{s.label}</span>}
            </span>
            <span className={cn("shrink-0 text-xs font-bold tabular-nums", dark ? "text-lime" : "text-ink")}>{clock(remaining(s, now))}</span>
          </li>
        );
      })}
    </ul>
  );
}
