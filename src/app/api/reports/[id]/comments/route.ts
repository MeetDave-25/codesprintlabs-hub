import { body, handle, HttpError, isStaff, requireApproved, str, uuid } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { notifyComment, safely } from "@/lib/server/push";
import { assertNotFlooding } from "@/lib/server/rate-limit";
import { after } from "next/server";
import type { Profile } from "@/lib/types";

async function assertCanSee(me: Profile, reportId: string) {
  const [r] = await db()`select user_id from daily_reports where id = ${reportId}`;
  if (!r || (r.user_id !== me.id && !isStaff(me))) throw new HttpError(404, "Report not found");
}

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/reports/[id]/comments">) => {
  const me = await requireApproved();
  const id = uuid((await ctx.params).id);
  await assertCanSee(me, id);
  const comments = await db()`
    select id, report_id, user_id, body, created_at from report_comments
    where report_id = ${id} order by created_at`;
  return { comments };
});

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/reports/[id]/comments">) => {
  const me = await requireApproved();
  const id = uuid((await ctx.params).id);
  await assertCanSee(me, id);
  const text = str((await body(req)).body, "Comment", { required: true, max: 2000 });
  await assertNotFlooding("report_comments", "user_id", me.id, 10, 60);
  const [comment] = await db()`
    insert into report_comments (report_id, user_id, body) values (${id}, ${me.id}, ${text})
    returning id, report_id, user_id, body, created_at`;
  after(safely(() => notifyComment(me, id, text)));
  return { comment };
});
