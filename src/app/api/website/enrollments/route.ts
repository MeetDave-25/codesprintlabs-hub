import { handle, requireStaff } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { listWebsiteEnrollments, mainSiteConfigured } from "@/lib/server/main-site";

/**
 * Internship enrollments from codesprintlabs.com, with each person's hub account
 * (if they have opened the hub). Mentors/admins only; phone numbers for admins only. Read-only.
 */
export const GET = handle(async () => {
  const me = await requireStaff();
  if (!mainSiteConfigured()) return { configured: false, enrollments: [] };
  const [enrollments, linked] = await Promise.all([
    listWebsiteEnrollments(),
    db()`select id, main_user_id::text as main_user_id, status from users where main_user_id is not null`,
  ]);
  const hub = new Map(linked.map((r) => [r.main_user_id as string, r]));
  return {
    configured: true,
    enrollments: enrollments.map((e) => ({
      ...e,
      phone: me.role === "admin" ? e.phone : "",
      hub_status: (hub.get(e.user_id)?.status as string | undefined) ?? null,
      hub_user_id: (hub.get(e.user_id)?.id as string | undefined) ?? null,
    })),
  };
});
