"use client";

import { Coffee, Play, Square, Timer, Zap } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { chime } from "@/components/hub/NotificationCenter";
import { Alert, Avatar, Sheet } from "@/components/ui";
import { api, isLiveUp } from "@/lib/api-client";
import { APP_CLOSED_MINUTES, SPRINT_PRESETS, SPRINT_XP } from "@/lib/gamify";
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
  /** Pause for a break. The reason goes to mentors and admins; the time worked so far counts. */
  takeBreak: (reason: string) => Promise<void>;
  /** Back from the break: the sprint continues where it stopped. */
  resume: () => Promise<void>;
  openSheet: () => void;
}

const Ctx = createContext<SprintState | null>(null);

export function useSprint() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useSprint must be used inside <SprintProvider>");
  return ctx;
}

const BREAK_REASONS = ["Lunch", "Tea or snack", "Personal work", "Not feeling well", "Internet or power problem"];

const endsAt = (s: Sprint) => new Date(s.started_at).getTime() + s.planned_minutes * 60_000 + (s.break_seconds ?? 0) * 1000;

/** Seconds left. It stands still during a break. */
export function remaining(s: Sprint, now: number) {
  return Math.max(0, Math.round((endsAt(s) - (s.paused_at ? new Date(s.paused_at).getTime() : now)) / 1000));
}

export function clock(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export const minutesLabel = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60 ? `${m % 60}m` : ""}`.trim() : `${m}m`);

/** Focus sprints: shared state for the timer sheet, header pill, "Sprinting now" lists and the report form. */
export function SprintProvider({ children }: { children: React.ReactNode }) {
  const { live: versions, me, onSprints } = useHub();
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
  }, [refresh, versions.mySprint]);
  // Everyone else's sprints come with the live update itself: no request.
  useEffect(
    () =>
      onSprints((r) => {
        setLive(r.live);
        setSkew(new Date(r.now).getTime() - Date.now());
      }),
    [onSprints],
  );
  /** After I changed something. With the live stream up, the update is already on its way. */
  const settle = useCallback(() => {
    if (!isLiveUp()) refresh().catch(() => {});
  }, [refresh]);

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

  // My sprint ran out: chime and celebrate. The live stream closes it; without that, ask for it.
  useEffect(() => {
    if (!mine || !now || remaining(mine, now) > 0 || announced.current === mine.id) return;
    announced.current = mine.id;
    chime();
    queueMicrotask(() => {
      setFinished(mine);
      setSheet(true);
    });
    if (!isLiveUp()) api("/api/sprints/current", { method: "POST" }).then(refresh).catch(() => {});
  }, [mine, now, refresh]);

  const start = useCallback(
    async (minutes: number, label: string, taskId?: string) => {
      const { sprint } = await api<{ sprint: Sprint }>("/api/sprints", { body: { minutes, label, task_id: taskId ?? null } });
      setFinished(null);
      setLive((prev) => [...prev.filter((s) => s.user_id !== me.id), sprint]);
      settle();
    },
    [me.id, settle],
  );

  const stop = useCallback(async () => {
    await api("/api/sprints/current", { method: "DELETE" });
    setLive((prev) => prev.filter((s) => s.user_id !== me.id));
    settle();
  }, [me.id, settle]);

  const change = useCallback(
    async (init: { method: string; body?: unknown }) => {
      try {
        const { sprint } = await api<{ sprint: Sprint }>("/api/sprints/break", init);
        setLive((prev) => prev.map((s) => (s.id === sprint.id ? { ...s, ...sprint } : s)));
        settle();
      } catch (err) {
        refresh().catch(() => {}); // the sprint may have ended meanwhile
        throw err;
      }
    },
    [refresh, settle],
  );
  const takeBreak = useCallback((reason: string) => change({ method: "POST", body: { reason } }), [change]);
  const resume = useCallback(() => change({ method: "DELETE" }), [change]);

  const value: SprintState = { live, mine, tracked, now, start, stop, takeBreak, resume, openSheet: () => setSheet(true) };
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

/** Start / watch / pause / stop my focus sprint. */
function SprintSheet({ finished, onClose }: { finished: Sprint | null; onClose: () => void }) {
  const { mine, tracked, now, start, stop, takeBreak, resume } = useSprint();
  const [reason, setReason] = useState<string | null>(null); // null = not asking for a break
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

  const paused = mine?.paused_at ? Math.max(0, Math.round((now - new Date(mine.paused_at).getTime()) / 1000)) : null;
  const left = mine ? remaining(mine, now) : 0;
  const total = mine ? mine.planned_minutes * 60 : 1;
  const pct = mine ? 1 - left / total : 0;
  const R = 88;
  const C = 2 * Math.PI * R;

  return (
    <Sheet open onClose={onClose} title={mine ? (paused !== null ? "On a break" : "Sprinting") : finished ? "Sprint complete" : "Focus sprint"}>
      {mine ? (
        <div className="flex flex-col items-center text-center">
          <div className="relative my-2 grid place-items-center">
            <svg width="210" height="210" viewBox="0 0 210 210" className="-rotate-90" aria-hidden>
              <circle cx="105" cy="105" r={R} fill="none" stroke="var(--color-cream-2)" strokeWidth="14" />
              <circle
                cx="105" cy="105" r={R} fill="none" stroke={paused !== null ? "var(--color-faint)" : "var(--color-ink)"} strokeWidth="14" strokeLinecap="round"
                strokeDasharray={C} strokeDashoffset={C * (1 - pct)} style={{ transition: "stroke-dashoffset 1s linear" }}
              />
            </svg>
            <div className="absolute inset-0 grid place-items-center">
              <div>
                <p className="text-5xl font-bold tracking-tight tabular-nums" role="timer" aria-live="off">{clock(left)}</p>
                <p className="mt-1 text-xs font-semibold tracking-wide text-muted uppercase">{paused !== null ? "left, paused" : `of ${mine.planned_minutes} min`}</p>
              </div>
            </div>
          </div>
          {mine.label && <p className="max-w-xs text-[15px] font-semibold">“{mine.label}”</p>}
          {paused !== null ? (
            <p className="mt-1 max-w-xs text-sm text-muted">
              {mine.break_reason ? `${mine.break_reason} · ` : ""}on a break for <b className="text-ink tabular-nums">{clock(paused)}</b>.
              {" "}Your {minutesLabel(mine.minutes ?? 0)} so far already count.
            </p>
          ) : (
            <p className="mt-1 max-w-xs text-sm text-muted">Notifications can wait. The team can see you&apos;re heads-down.</p>
          )}
          <p className={cn("mt-3 w-full rounded-2xl px-4 py-2.5 text-sm", mine.app_closed ? "bg-amber-100 text-amber-900" : "bg-cream-2 text-muted")}>
            {mine.app_closed
              ? "The hub was closed for too long, so this sprint earns no XP. Your minutes still count."
              : `Keep the hub open. If it's closed for more than ${APP_CLOSED_MINUTES} minutes in total, this sprint earns no XP.`}
          </p>
          {paused === null && reason !== null ? (
            <form className="mt-5 w-full text-left" onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await takeBreak(reason.trim());
                setReason(null);
              });
            }}>
              <label className="label" htmlFor="break-reason">Why are you taking a break?</label>
              <div className="mb-2 flex flex-wrap gap-2">
                {BREAK_REASONS.map((r) => (
                  <button key={r} type="button" onClick={() => setReason(r)}
                    className={cn("min-h-10 rounded-full border px-3.5 text-sm font-medium transition",
                      reason === r ? "border-ink bg-ink text-lime" : "border-line-strong bg-paper hover:bg-cream-2")}>
                    {r}
                  </button>
                ))}
              </div>
              <input id="break-reason" className="input" maxLength={200} minLength={3} required autoFocus value={reason}
                onChange={(e) => setReason(e.target.value)} placeholder="Or write your own reason" />
              <p className="hint">Sent to your mentor and admin. Other interns can&apos;t see it.</p>
              {error && <Alert tone="error" className="mt-3">{error}</Alert>}
              <div className="mt-4 flex gap-2">
                <button type="button" className="btn-outline" onClick={() => setReason(null)}>Cancel</button>
                <button className="btn-primary flex-1" disabled={busy || reason.trim().length < 3}><Coffee size={16} /> Start break</button>
              </div>
            </form>
          ) : (
            <>
              {error && <Alert tone="error" className="mt-3 w-full">{error}</Alert>}
              {paused !== null ? (
                <button className="btn-primary mt-5 w-full" disabled={busy} onClick={() => run(resume)}><Play size={16} /> Continue sprint</button>
              ) : (
                <button className="btn-primary mt-5 w-full" disabled={busy} onClick={() => setReason("")}><Coffee size={16} /> Take a break</button>
              )}
              <button className="btn-outline mt-2 w-full" disabled={busy} onClick={() => run(stop)}>
                <Square size={15} /> {paused !== null ? "End sprint" : "Stop early"} (minutes so far still count)
              </button>
              {paused !== null && <p className="hint mt-3">After 3 hours on a break, the sprint ends by itself.</p>}
            </>
          )}
        </div>
      ) : (
        <div>
          {finished && (
            <div className="mb-5 rounded-3xl bg-lime p-5 text-center">
              <p className="text-4xl">🎉</p>
              <p className="mt-1 text-lg font-bold tracking-tight">{finished.planned_minutes} minutes of focus!</p>
              <p className="text-sm text-ink/70">
                {finished.app_closed ? "The hub was closed for too long, so this one earns no XP." : "Take a 5-minute break, then go again."}
              </p>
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
                <span className="block text-xs opacity-70">min</span>
                <span className="mt-1 block text-xs font-semibold">+{SPRINT_XP.find((s) => s.minutes <= m)?.xp ?? 0} XP</span>
              </button>
            ))}
          </div>
          {error && <Alert tone="error" className="mt-3">{error}</Alert>}
          <button className="btn-primary mt-5 w-full" disabled={busy} onClick={() => run(() => start(minutes, label))}>
            <Zap size={16} /> Start {minutes}-minute sprint
          </button>
          <p className="mt-3 text-center text-xs text-muted">
            Today: <b className="text-ink">{minutesLabel(tracked.minutes)}</b> focused in {tracked.count} sprint{tracked.count === 1 ? "" : "s"}.
            XP is added when you send today&apos;s report. Keep the hub open while the timer runs.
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
  const paused = !!mine?.paused_at;
  return (
    <button
      onClick={openSheet}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-bold transition active:scale-95",
        paused ? "bg-amber-100 text-amber-900" : running ? "bg-lime text-ink" : dark ? "bg-white/5 text-cream/80 hover:bg-white/10 hover:text-lime" : "border border-line bg-paper hover:border-line-strong",
        className,
      )}
      aria-label={paused ? "On a break: open timer to continue" : running ? "Sprint running: open timer" : "Start a focus sprint"}
    >
      {paused ? <Coffee size={15} /> : running ? <Timer size={15} className="animate-pulse" /> : <Zap size={15} />}
      <span className="tabular-nums">{paused ? "On break" : running ? clock(remaining(mine, now)) : "Focus"}</span>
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
              {(s.break_reason || s.label) && (
                <span className={cn("block truncate text-xs", dark ? "text-cream/50" : "text-muted")}>{s.break_reason || s.label}</span>
              )}
            </span>
            <span className={cn("shrink-0 text-xs font-bold tabular-nums", dark ? "text-lime" : "text-ink")}>{s.paused_at ? "On break" : clock(remaining(s, now))}</span>
          </li>
        );
      })}
    </ul>
  );
}
