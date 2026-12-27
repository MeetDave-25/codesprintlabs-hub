import { handle, requireApproved } from "@/lib/server/auth";
import { loadPoints } from "@/lib/server/website-work";

/** Task points from codesprintlabs.com, ranked. */
export const GET = handle(async () => ({ points: await loadPoints(await requireApproved()) }));
