import { handle, requireApproved } from "@/lib/server/auth";
import { loadGame } from "@/lib/server/team";

/** XP, streaks, badges and ranks for everyone. */
export const GET = handle(async () => loadGame(await requireApproved()));
