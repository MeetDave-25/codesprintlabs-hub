import { handle, requireApproved } from "@/lib/server/auth";
import { finishDueSprints, stopSprint } from "@/lib/server/sprints";

/** Stop my running sprint early. The minutes focused so far count; under a minute is discarded. */
export const DELETE = handle(async () => ({ sprint: await stopSprint((await requireApproved()).id) }));

/** Close sprints whose time ran out (for hubs without the live stream, which does it by itself). */
export const POST = handle(async () => {
  await requireApproved();
  await finishDueSprints();
});
