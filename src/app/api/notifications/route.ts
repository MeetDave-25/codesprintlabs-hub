import { body, handle, requireApproved } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { pushConfigured } from "@/lib/server/push";
import { NOTIFY_KEYS, withDefaults } from "@/lib/notify";

/** My notification settings, the public push key, and how many of my devices get pushes. */
export const GET = handle(async () => {
  const me = await requireApproved();
  const [row] = await db()`
    select notify_prefs, (select count(*)::int from push_subscriptions where user_id = ${me.id}) as devices
    from users where id = ${me.id}`;
  return {
    prefs: withDefaults(row?.notify_prefs),
    devices: row?.devices ?? 0,
    vapidKey: pushConfigured() ? process.env.VAPID_PUBLIC_KEY : null,
  };
});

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
