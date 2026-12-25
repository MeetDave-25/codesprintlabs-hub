/** Shared by the browser and the server: reactions, kudos, moods, XP levels and badges. */

export const REACTIONS = ["👍", "❤️", "😂", "🎉", "🔥", "👀", "🙏", "✅", "🚀", "💯"] as const;

export const KUDOS_EMOJI = ["🙌", "🚀", "🧠", "🔥", "💡", "🤝", "🏆", "💛"] as const;
export const KUDOS_PER_DAY = 5;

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

/** How XP is earned (also shown on the Team page). */
export const XP_RULES = [
  { label: "Daily report", xp: "10 + 2 per completed item (max 30)" },
  { label: "Task done", xp: "15 (up to 5 tasks a day)" },
  { label: "Focus sprint", xp: "1 per 5 minutes" },
  { label: "Kudos received", xp: "10" },
  { label: "Kudos given", xp: "2" },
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
  tasks_done: number;
  best_focus_day: number; // minutes
  sprints: number;
  kudos_given: number;
  kudos_received: number;
}

export const BADGES: { id: string; emoji: string; name: string; hint: string; earned: (s: BadgeStats) => boolean }[] = [
  { id: "first-report", emoji: "📝", name: "First report", hint: "Submit your first daily report", earned: (s) => s.reports >= 1 },
  { id: "streak-7", emoji: "🔥", name: "On fire", hint: "Report 7 days in a row", earned: (s) => s.best_streak >= 7 },
  { id: "streak-30", emoji: "☄️", name: "Unstoppable", hint: "Report 30 days in a row", earned: (s) => s.best_streak >= 30 },
  { id: "hours-100", emoji: "⏳", name: "Century", hint: "100 verified hours (measured by focus sprints)", earned: (s) => s.hours >= 100 },
  { id: "tasks-10", emoji: "✅", name: "Closer", hint: "Finish 10 tasks", earned: (s) => s.tasks_done >= 10 },
  { id: "deep-focus", emoji: "🧘", name: "Deep focus", hint: "4 hours of sprints in one day", earned: (s) => s.best_focus_day >= 240 },
  { id: "sprinter", emoji: "⚡", name: "Sprinter", hint: "Finish 25 focus sprints", earned: (s) => s.sprints >= 25 },
  { id: "team-player", emoji: "🤝", name: "Team player", hint: "Give 10 kudos", earned: (s) => s.kudos_given >= 10 },
  { id: "fan-favourite", emoji: "💛", name: "Fan favourite", hint: "Receive 10 kudos", earned: (s) => s.kudos_received >= 10 },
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
