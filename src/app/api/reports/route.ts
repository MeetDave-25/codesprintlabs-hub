import { body, handle, HttpError, isDate, isStaff, requireApproved, str, strList, UUID_RE } from "@/lib/server/auth";
import { REPORT_COLUMNS } from "@/lib/server/columns";
import { db } from "@/lib/server/db";
import { HUB_TZ } from "@/lib/server/sprints";
import { notifyReport, safely } from "@/lib/server/push";
import { after } from "next/server";

/**
 * GET ?from=YYYY-MM-DD&to=YYYY-MM-DD&user=<id>
 * Interns only ever get their own reports; mentors/admins can see everyone's.
 */
export const GET = handle(async (req: Request) => {
  const me = await requireApproved();
  const p = new URL(req.url).searchParams;
  const from = isDate(p.get("from")) ? p.get("from") : null;
  const to = isDate(p.get("to")) ? p.get("to") : null;
  let user = p.get("user");
  if (user && !UUID_RE.test(user)) throw new HttpError(400, "Invalid user");
  if (!isStaff(me)) user = me.id;

  const rows = await db().query(
    `select ${REPORT_COLUMNS},
            (select count(*)::int from report_comments rc where rc.report_id = r.id) as comment_count
     from daily_reports r
     where ($1::uuid is null or user_id = $1)
       and ($2::date is null or report_date >= $2)
       and ($3::date is null or report_date <= $3)
     order by report_date desc, created_at desc
     limit 500`,
    [user, from, to],
  );
  return { reports: rows };
});

/** Create or update my report for a given day. */
export const PUT = handle(async (req: Request) => {
  const me = await requireApproved();
  const b = await body(req);
  if (!isDate(b.report_date)) throw new HttpError(400, "Pick a valid date");
  const hours = Number(b.hours);
  if (!Number.isFinite(hours) || hours < 0 || hours > 24) throw new HttpError(400, "Hours must be between 0 and 24");
  const completed = strList(b.completed, "Completed tasks");
  const inProgress = strList(b.in_progress, "In-progress tasks");
  const removed = strList(b.removed, "Removed tasks");
  const blockers = str(b.blockers, "Blockers", { max: 2000 });
  const notes = str(b.notes, "Notes", { max: 2000 });
  const scale = (v: unknown, field: string) => {
    if (v == null || v === "") return null;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > 5) throw new HttpError(400, `${field} must be 1–5`);
    return n;
  };
  const mood = scale(b.mood, "Mood");
  const confidence = scale(b.confidence, "Confidence");
  if (!completed.length && !inProgress.length && !removed.length && !notes) {
    throw new HttpError(400, "Add at least one task or a note");
  }
  // No reports for future days, and no new ones far in the past (they'd fake streaks and XP).
  // Reports that already exist can still be edited.
  const [when] = await db()`
    select ${b.report_date}::date > (now() at time zone ${HUB_TZ})::date + 1 as future,
           ${b.report_date}::date < (now() at time zone ${HUB_TZ})::date - 14 as old,
           exists (select 1 from daily_reports where user_id = ${me.id} and report_date = ${b.report_date}::date) as existing`;
  if (when.future) throw new HttpError(400, "You can't report a day that hasn't happened yet");
  if (when.old && !when.existing) throw new HttpError(400, "Reports can be added for the last 14 days only");

  const rows = await db().query(
    `insert into daily_reports (user_id, report_date, hours, completed, in_progress, removed, blockers, notes, mood, confidence)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     on conflict (user_id, report_date) do update set
       hours = excluded.hours, completed = excluded.completed, in_progress = excluded.in_progress,
       removed = excluded.removed, blockers = excluded.blockers, notes = excluded.notes,
       mood = excluded.mood, confidence = excluded.confidence
     returning ${REPORT_COLUMNS}, (xmax = 0) as inserted`,
    [me.id, b.report_date, Math.round(hours * 100) / 100, completed, inProgress, removed, blockers, notes, mood, confidence],
  );
  const { inserted, ...report } = rows[0];
  // Only a brand-new report notifies mentors (not every edit of it).
  if (inserted) after(safely(() => notifyReport(me, report as Parameters<typeof notifyReport>[1])));
  return { report };
});
