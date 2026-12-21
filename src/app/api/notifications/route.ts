import { body, handle, requireApproved } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { notificationSettings } from "@/lib/server/lists";
import { NOTIFY_KEYS, withDefaults } from "@/lib/notify";

/** My notification settings, the public push key, and how many of my devices get pushes. */
export const GET = handle(async () => notificationSettings(await requireApproved()));

/** Turn notification kinds on/off: { prefs: { dms: true, channels: false, ... } } */
export const PATCH = handle(async (req: Request) => {
  const me = await requireApproved();
  const raw = ((await body(req)).prefs ?? {}) as Record<string, unknown>;
  const changes = Object.fromEntries(NOTIFY_KEYS.filter((k) => typeof raw[k] === "boolean").map((k) => [k, raw[k]]));
  const [row] = await db()`
    update users set notify_prefs = notify_prefs || ${JSON.stringify(changes)}::jsonb
    where id = ${me.id} returning notify_prefs`;
  return { prefs: withDefaults(row?.notify_prefs) };
});
