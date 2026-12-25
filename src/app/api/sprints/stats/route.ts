import { handle, HttpError, isDate, isStaff, requireApproved, UUID_RE } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { HUB_TZ } from "@/lib/server/sprints";

/**
 * GET ?from=YYYY-MM-DD&to=YYYY-MM-DD&user=<id>
 * Focus minutes tracked per person per day, for tracked-vs-reported hours.
 * Interns only get their own.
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
    `select user_id, (started_at at time zone $4)::date::text as date,
            sum(minutes)::int as minutes, count(*) filter (where ended_at is not null)::int as sprints
     from sprints
     where minutes is not null
       and ($1::uuid is null or user_id = $1)
       and ($2::date is null or (started_at at time zone $4)::date >= $2)
       and ($3::date is null or (started_at at time zone $4)::date <= $3)
     group by 1, 2 order by 2 desc limit 2000`,
    [user, from, to, HUB_TZ],
  );
  return { days: rows };
});
