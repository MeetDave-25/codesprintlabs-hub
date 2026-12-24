import { body, handle, HttpError, requireApproved, UUID_RE, uuid } from "@/lib/server/auth";
import { giveKudos, listKudos } from "@/lib/server/team";

/** GET ?user=<id> — the kudos wall (latest 60), or kudos one person received. */
export const GET = handle(async (req: Request) => {
  await requireApproved();
  const user = new URL(req.url).searchParams.get("user");
  if (user && !UUID_RE.test(user)) throw new HttpError(400, "Invalid user");
  return { kudos: await listKudos(user) };
});

/** Give kudos: { to, emoji, message }. Up to 5 a day, never to yourself. */
export const POST = handle(async (req: Request) => {
  const me = await requireApproved();
  const b = await body(req);
  return { kudos: await giveKudos(me, uuid(b.to, "teammate"), b) };
});
