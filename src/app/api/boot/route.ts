import { handle, requireUser } from "@/lib/server/auth";
import { listChannels, listUsers, notificationSettings } from "@/lib/server/lists";

/**
 * Everything the hub needs to open, in one round trip: me, people, channels and
 * notification settings. Not-yet-approved accounts only get themselves.
 */
export const GET = handle(async () => {
  const user = await requireUser();
  if (user.status !== "approved") return { user };
  const [users, channels, notifications] = await Promise.all([listUsers(user), listChannels(user), notificationSettings(user)]);
  return { user, users, channels, notifications };
});
