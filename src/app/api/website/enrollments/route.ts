import { handle, requireStaff } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { listWebsiteEnrollments, mainSiteConfigured } from "@/lib/server/main-site";

/**
 * Internship enrollments from codesprintlabs.com, with whether each person has
 * opened the hub yet. Mentors/admins only. Read-only.
 */
export const GET = handle(async () => {
  await requireStaff();
  if (!mainSiteConfigured()) return { configured: false, enrollments: [] };
  const [enrollments, linked] = await Promise.all([
    listWebsiteEnrollments(),
    db()`select main_user_id::text as main_user_id, status from users where main_user_id is not null`,
  ]);
  const hub = new Map(linked.map((r) => [r.main_user_id as string, r.status as string]));
  return {
    configured: true,
    enrollments: enrollments.map((e) => ({ ...e, hub_status: hub.get(e.user_id) ?? null })),
  };
});
