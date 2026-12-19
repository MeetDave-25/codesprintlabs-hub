import { clearSessionCookie, handle } from "@/lib/server/auth";

export const POST = handle(async () => {
  await clearSessionCookie();
  return { ok: true };
});
