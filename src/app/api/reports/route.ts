import { body, handle, HttpError, isDate, isStaff, requireApproved, str, strList, UUID_RE } from "@/lib/server/auth";
import { reportColumns } from "@/lib/server/columns";
import { db } from "@/lib/server/db";
import { HUB_TZ } from "@/lib/server/sprints";
import { notifyReport, safely } from "@/lib/server/push";
import { after } from "next/server";

/**
 * GET ?from=YYYY-MM-DD&to=YYYY-MM-DD&user=<id>
 * Interns only ever get their own reports; mentors/admins can see everyone's.
 * For one person, `total_hours` is the sum of all their reports, whatever the dates asked for.
 */
export const GET = handle(async (req: Request) => {
  const me = await requireApproved();
  const p = new URL(req.url).searchParams;
  const from = isDate(p.get("from")) ? p.get("from") : null;
  const to = isDate(p.get("to")) ? p.get("to") : null;
  let user = p.get("user");
  if (user && !UUID_RE.test(user)) throw new HttpError(400, "Invalid user");
  if (!isStaff(me)) user = me.id;

  const listing = db().query(
    `select ${reportColumns("r")},
            (select count(*)::int from report_comments rc where rc.report_id = r.id) as comment_count
     from daily_reports r
     where ($1::uuid is null or user_id = $1)
       and ($2::date is null or report_date >= $2)
       and ($3::date is null or report_date <= $3)
     order by report_date desc, created_at desc
     limit 500`,
    [user, from, to],
  );
  if (!user) return { reports: await listing };
  const [rows, [sum]] = await Promise.all([
    listing,
    db()`select coalesce(sum(hours), 0)::float8 as total from daily_reports where user_id = ${user}`,
  ]);
  return { reports: rows, total_hours: sum.total as number };
});

/** Submit my report for today. Once in, it is locked (only an admin can delete it). */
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
  const extraReason = str(b.extra_reason, "Reason for extra hours", { max: 300 });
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
  // A daily report is for today only (in the hub's time zone), and it locks once submitted:
  // no back-filling missed days, no editing or re-submitting afterwards.
  const [when] = await db()`
    select ${b.report_date}::date = (now() at time zone ${HUB_TZ})::date as today,
           extract(epoch from (now() at time zone ${HUB_TZ}) - date_trunc('day', now() at time zone ${HUB_TZ}))::float8 / 3600 as passed,
           exists (select 1 from daily_reports where user_id = ${me.id} and report_date = ${b.report_date}::date) as existing,
           (select coalesce(sum(minutes), 0)::int from sprints
            where user_id = ${me.id}
              and (started_at at time zone ${HUB_TZ})::date = ${b.report_date}::date) as tracked`;
  if (!when.today) throw new HttpError(400, "Daily reports can only be submitted for today");
  if (when.existing) throw new HttpError(409, "You've already submitted today's report. It can't be changed.");
  // Never more hours than today has had so far (rounded up to the next quarter hour, as the form counts).
  const passed = Math.ceil((when.passed as number) * 4) / 4;
  if (hours > passed) {
    throw new HttpError(400, `Today is only ${passed} hours old, so you can't report ${hours}. Send the report when you're done for the day.`);
  }
  // Hours without the focus timer count too: they just need a short note on what they were for.
  // (15 minutes of slack, so rounding never asks for a reason.)
  const selfReported = hours - (when.tracked as number) / 60;
  if (selfReported > 0.25 && extraReason.length < 3) {
    throw new HttpError(400, "Add a few words on what you worked on without the focus timer");
  }

  // "do nothing" closes the race where two submits arrive at once: only the first one lands.
  const rows = await db().query(
    `insert into daily_reports (user_id, report_date, hours, completed, in_progress, removed, blockers, notes, mood, confidence, extra_reason)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     on conflict (user_id, report_date) do nothing
     returning ${reportColumns()}`,
    [me.id, b.report_date, Math.round(hours * 100) / 100, completed, inProgress, removed, blockers, notes, mood, confidence,
      selfReported > 0.25 ? extraReason : ""],
  );
  if (!rows[0]) throw new HttpError(409, "You've already submitted today's report. It can't be changed.");
  const report = rows[0];
  after(safely(() => notifyReport(me, report as Parameters<typeof notifyReport>[1])));
  return { report };
});
