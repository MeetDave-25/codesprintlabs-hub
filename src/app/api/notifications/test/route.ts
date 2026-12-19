import { handle, HttpError, requireApproved } from "@/lib/server/auth";
import { pushConfigured, pushTo } from "@/lib/server/push";

/** Send a test notification to all my devices. */
export const POST = handle(async () => {
  const me = await requireApproved();
  if (!pushConfigured()) throw new HttpError(503, "Push notifications are not set up on the server (VAPID keys missing)");
  await pushTo([me.id], null, {
    title: "🔔 Notifications are on",
    body: "You'll get messages, reports and tasks here, even when the hub is closed.",
    url: "/hub",
    tag: "test",
  });
  return { ok: true };
});
