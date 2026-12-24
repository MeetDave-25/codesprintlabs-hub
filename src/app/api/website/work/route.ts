import { body, handle, requireApproved } from "@/lib/server/auth";
import { answerUpdate, loadWork } from "@/lib/server/website-work";

/** My internship, project team and tasks from codesprintlabs.com. Staff get every team and the newest submissions. */
export const GET = handle(async () => loadWork(await requireApproved()));

/** Share my latest submission of a task with the team, or not: { taskId, share, note? }. */
export const POST = handle(async (req: Request) => {
  const me = await requireApproved();
  const b = await body(req);
  return answerUpdate(me, { taskId: b.taskId, share: b.share, note: b.note });
});
