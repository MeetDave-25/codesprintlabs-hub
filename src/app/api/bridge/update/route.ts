import { body, handle } from "@/lib/server/auth";
import { requireWebsiteUser } from "@/lib/server/sso";
import { answerUpdate } from "@/lib/server/website-work";

/** The same "share this with the team?" answer, given on codesprintlabs.com right after submitting. */
export const POST = handle(async (req: Request) => {
  const me = await requireWebsiteUser(req);
  const b = await body(req);
  return answerUpdate(me, { taskId: b.taskId, share: b.share, note: b.note });
});
