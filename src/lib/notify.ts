/** Notification settings, shared by the browser and the server. Missing keys mean "on". */
export const NOTIFY_KEYS = ["dms", "mentions", "channels", "reports", "comments", "tasks", "kudos", "sound"] as const;
export type NotifyKey = (typeof NOTIFY_KEYS)[number];
export type NotifyPrefs = Record<NotifyKey, boolean>;

export const NOTIFY_LABELS: Record<NotifyKey, { label: string; hint: string; staffOnly?: boolean }> = {
  dms: { label: "Direct messages", hint: "When someone messages you" },
  mentions: { label: "Replies & mentions", hint: "When someone @mentions you or replies in a thread you're in" },
  channels: { label: "Channel messages", hint: "Every new message in #general, #announcements and other channels" },
  reports: { label: "Daily reports", hint: "When an intern submits a report or takes a break", staffOnly: true },
  comments: { label: "Report comments", hint: "Feedback on your reports, or replies where you commented" },
  tasks: { label: "Tasks", hint: "When a task is assigned to you" },
  kudos: { label: "Kudos", hint: "When a teammate gives you kudos" },
  sound: { label: "Sound", hint: "Play a soft sound for pop-ups while the hub is open" },
};

export function withDefaults(raw: unknown): NotifyPrefs {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(NOTIFY_KEYS.map((k) => [k, src[k] !== false])) as NotifyPrefs;
}

/** What a push notification carries (also what the service worker shows). */
export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}
