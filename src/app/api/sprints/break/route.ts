import { after } from "next/server";
import { body, handle, HttpError, isDate, isStaff, requireApproved, str, UUID_RE } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { notifyBreak, safely } from "@/lib/server/push";
import { assertActionRate } from "@/lib/server/rate-limit";
import { finishDueSprints, HUB_TZ, pauseSprint, resumeSprint } from "@/lib/server/sprints";

/**
 * GET ?user=<id>&from=YYYY-MM-DD&to=YYYY-MM-DD
 * Breaks with their reasons, newest first. Interns only ever get their own.
 */
export const GET = handle(async (req: Request) => {
  const me = await requireApproved();
  const p = new URL(req.url).searchParams;
  const from = isDate(p.get("from")) ? p.get("from") : null;
  const to = isDate(p.get("to")) ? p.get("to") : null;
  let user = p.get("user");
  if (user && !UUID_RE.test(user)) throw new HttpError(400, "Invalid user");
  if (!isStaff(me)) user = me.id;
  const breaks = await db().query(
    `select id, user_id, reason, started_at, ended_at, came_back from sprint_breaks
     where ($1::uuid is null or user_id = $1)
       and ($2::date is null or (started_at at time zone $4)::date >= $2)
       and ($3::date is null or (started_at at time zone $4)::date <= $3)
     order by started_at desc limit 200`,
    [user, from, to, HUB_TZ],
  );
  return { breaks };
});

/** Take a break from my running sprint: { reason }. The time worked so far counts; mentors and admins are told. */
export const POST = handle(async (req: Request) => {
  const me = await requireApproved();
  const reason = str((await body(req)).reason, "Reason", { max: 200, required: true });
  if (reason.length < 3) throw new HttpError(400, "Say in a few words why you're taking a break");
  await assertActionRate("break", me.id, 20, 3600);
  await finishDueSprints();
  const sprint = await pauseSprint(me.id, reason);
  if (!sprint) throw new HttpError(409, "You don't have a sprint running");
  after(safely(() => notifyBreak(me, reason, sprint.minutes)));
  return { sprint };
});

/** Back from the break: the sprint continues with the time it had left. */
export const DELETE = handle(async () => {
  const me = await requireApproved();
  await finishDueSprints();
  const sprint = await resumeSprint(me.id);
  if (!sprint) throw new HttpError(409, "This break is already over. If it was very long, start a new sprint.");
  return { sprint };
});
