/** Shared by the browser and the server: reactions, kudos, moods, XP levels and badges. */

export const REACTIONS = ["👍", "❤️", "😂", "🎉", "🔥", "👀", "🙏", "✅", "🚀", "💯"] as const;

export const KUDOS_EMOJI = ["🙌", "🚀", "🧠", "🔥", "💡", "🤝", "🏆", "💛"] as const;
export const KUDOS_PER_DAY = 1;
/** Long enough to say what they did, so "thanks bro" doesn't earn XP. */
export const KUDOS_MIN_CHARS = 20;

/** Team Pulse: 1–5. */
export const MOODS = [
  { v: 1, emoji: "😫", label: "Rough" },
  { v: 2, emoji: "😕", label: "Meh" },
  { v: 3, emoji: "😐", label: "Okay" },
  { v: 4, emoji: "🙂", label: "Good" },
  { v: 5, emoji: "🤩", label: "Great" },
] as const;
export const CONFIDENCE = [
  { v: 1, label: "Lost" },
  { v: 2, label: "Unsure" },
  { v: 3, label: "Getting there" },
  { v: 4, label: "Confident" },
  { v: 5, label: "Nailing it" },
] as const;
export const moodEmoji = (v: number | null | undefined) => (v ? MOODS[v - 1]?.emoji ?? "" : "");

export const SPRINT_PRESETS = [25, 50, 90] as const;

/**
 * XP amounts and limits, used by the calculation in lib/server/team.ts, for work from `from` on.
 * Everything before that day keeps the XP it had under the old rules.
 * Points come from work a mentor can read in a daily report. The hub's own task board gives none:
 * anyone can add a task there and tick it off. Reviewed tasks earn points on codesprintlabs.com.
 */
export const XP = {
  from: "2026-12-27",
  report: 5,
  /** Instead of `report`, when there was a report the day before too. */
  streakReport: 10,
  /** A report with fewer hours than this earns nothing and doesn't keep a streak going. */
  minHours: 0.5,
  task: 3,
  /** The first `fullDay` tasks earn `task` each; reporting more than that adds `bonus` once. */
  fullDay: 7,
  bonus: 10,
  /** Reported tasks that count without any focus time; every `taskMinutes` of focus that day adds one. */
  freeTasks: 2,
  taskMinutes: 30,
  /** Shorter lines ("work", "done task") don't count. */
  taskChars: 10,
  /** Most XP from focus sprints in a day (only on days with a report). */
  maxSprints: 60,
  kudos: 5,
} as const;

/** XP for one focus sprint, by the minutes really focused. */
export const SPRINT_XP = [
  { minutes: 90, xp: 30 },
  { minutes: 50, xp: 20 },
  { minutes: 25, xp: 10 },
] as const;

/** A sprint earns nothing once the hub was closed for longer than this, all gaps added up. */
export const APP_CLOSED_MINUTES = 5;

/** How XP is earned (also shown on the Team page and on codesprintlabs.com). */
export const XP_RULES = [
  { label: "Daily report", xp: `${XP.report}` },
  { label: "Daily report on a streak", xp: `${XP.streakReport}` },
  { label: "Each new task in your report", xp: `${XP.task} (first ${XP.fullDay})` },
  { label: `More than ${XP.fullDay} tasks in a day`, xp: `+${XP.bonus} extra` },
  { label: "Tasks that count", xp: `${XP.freeTasks}, +1 per ${XP.taskMinutes} min of focus` },
  { label: [...SPRINT_XP].reverse().map((s) => s.minutes).join(" / ") + " min focus sprint", xp: [...SPRINT_XP].reverse().map((s) => s.xp).join(" / ") },
  { label: "Kudos from a teammate", xp: `${XP.kudos}` },
];

export const LEVELS = [
  { xp: 0, name: "Rookie" },
  { xp: 100, name: "Coder" },
  { xp: 300, name: "Builder" },
  { xp: 600, name: "Shipper" },
  { xp: 1000, name: "Hacker" },
  { xp: 1500, name: "Engineer" },
  { xp: 2200, name: "Architect" },
  { xp: 3000, name: "Wizard" },
  { xp: 4000, name: "Legend" },
  { xp: 5500, name: "Mythic" },
];

export function levelFor(xp: number) {
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].xp) i++;
  const cur = LEVELS[i];
  const next = LEVELS[i + 1] ?? null;
  const progress = next ? (xp - cur.xp) / (next.xp - cur.xp) : 1;
  return { level: i + 1, name: cur.name, xp, next: next?.xp ?? null, progress: Math.max(0, Math.min(1, progress)) };
}

export interface BadgeStats {
  reports: number;
  best_streak: number;
  hours: number;
  tasks_done: number; // tasks in reports that earned XP
  best_focus_day: number; // minutes
  sprints: number; // of 25 minutes or more
  kudos_given: number; // different teammates
  kudos_received: number; // different teammates
}

export const BADGES: { id: string; emoji: string; name: string; hint: string; earned: (s: BadgeStats) => boolean }[] = [
  { id: "first-report", emoji: "📝", name: "First report", hint: "Submit your first daily report", earned: (s) => s.reports >= 1 },
  { id: "streak-7", emoji: "🔥", name: "On fire", hint: "Report 7 days in a row", earned: (s) => s.best_streak >= 7 },
  { id: "streak-30", emoji: "☄️", name: "Unstoppable", hint: "Report 30 days in a row", earned: (s) => s.best_streak >= 30 },
  { id: "hours-100", emoji: "⏳", name: "Century", hint: "100 hours reported", earned: (s) => s.hours >= 100 },
  { id: "tasks-10", emoji: "✅", name: "Closer", hint: "Report 10 finished tasks", earned: (s) => s.tasks_done >= 10 },
  { id: "deep-focus", emoji: "🧘", name: "Deep focus", hint: "4 hours of sprints in one day", earned: (s) => s.best_focus_day >= 240 },
  { id: "sprinter", emoji: "⚡", name: "Sprinter", hint: "Finish 25 sprints of 25+ minutes", earned: (s) => s.sprints >= 25 },
  { id: "team-player", emoji: "🤝", name: "Team player", hint: "Thank 10 different teammates", earned: (s) => s.kudos_given >= 10 },
  { id: "fan-favourite", emoji: "💛", name: "Fan favourite", hint: "Get kudos from 10 different teammates", earned: (s) => s.kudos_received >= 10 },
];

export interface PlayerStats extends BadgeStats {
  user_id: string;
  xp: number;
  week_xp: number;
  last_week_xp: number;
  streak: number; // current streak (days, ending today or yesterday)
  focus_minutes: number;
  badges: string[];
}
