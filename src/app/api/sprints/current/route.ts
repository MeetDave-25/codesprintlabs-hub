import { handle, requireApproved } from "@/lib/server/auth";
import { stopSprint } from "@/lib/server/sprints";

/** Stop my running sprint early. The minutes focused so far count; under a minute is discarded. */
export const DELETE = handle(async () => ({ sprint: await stopSprint((await requireApproved()).id) }));
