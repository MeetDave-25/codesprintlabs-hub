import { handle, requireApproved } from "@/lib/server/auth";
import { loadGame } from "@/lib/server/team";

/** XP, streaks, badges and ranks for everyone. X-Hub-After: the time of the newest change the browser heard of. */
export const GET = handle(async (req: Request) => {
  const me = await requireApproved();
  return loadGame(me, Number(req.headers.get("x-hub-after")) || 0);
});
