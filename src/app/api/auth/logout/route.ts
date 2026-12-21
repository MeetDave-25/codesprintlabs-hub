import { clearSessionCookie, currentUser, handle } from "@/lib/server/auth";
import { db } from "@/lib/server/db";

/**
 * Sign out. With { endpoint } (this device's push subscription) the device also stops
 * getting this account's notifications, so a shared computer doesn't keep showing DMs.
 */
export const POST = handle(async (req: Request) => {
  const b = (await req.json().catch(() => ({}))) as { endpoint?: unknown };
  const me = await currentUser().catch(() => null);
  if (me && typeof b.endpoint === "string" && b.endpoint.length <= 1000) {
    await db()`delete from push_subscriptions where endpoint = ${b.endpoint} and user_id = ${me.id}`;
  }
  await clearSessionCookie();
  return { ok: true };
});
