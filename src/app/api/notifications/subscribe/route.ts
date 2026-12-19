import { body, handle, HttpError, requireApproved, str } from "@/lib/server/auth";
import { db } from "@/lib/server/db";

/** Register this browser/phone for push notifications (the browser's PushSubscription JSON). */
export const POST = handle(async (req: Request) => {
  const me = await requireApproved();
  const b = await body<{ endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }>(req);
  const endpoint = str(b.endpoint, "endpoint", { required: true, max: 1000 });
  const p256dh = str(b.keys?.p256dh, "p256dh", { required: true, max: 200 });
  const auth = str(b.keys?.auth, "auth", { required: true, max: 100 });
  if (!/^https:\/\//.test(endpoint)) throw new HttpError(400, "Invalid push endpoint");
  const ua = (req.headers.get("user-agent") ?? "").slice(0, 300);
  // A device belongs to whoever signed in on it last.
  await db()`
    insert into push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
    values (${me.id}, ${endpoint}, ${p256dh}, ${auth}, ${ua})
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh,
      auth = excluded.auth, user_agent = excluded.user_agent`;
  return { ok: true };
});

/** Stop pushes to this device. */
export const DELETE = handle(async (req: Request) => {
  const me = await requireApproved();
  const endpoint = str((await body(req)).endpoint, "endpoint", { required: true, max: 1000 });
  await db()`delete from push_subscriptions where endpoint = ${endpoint} and user_id = ${me.id}`;
  return { ok: true };
});
