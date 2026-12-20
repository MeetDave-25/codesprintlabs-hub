import { body, handle, HttpError, isDate, requireApproved, str } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { finishDueSprints, HUB_TZ, SPRINT_COLUMNS } from "@/lib/server/sprints";

/**
 * GET ?date=YYYY-MM-DD
 * Who is sprinting right now, my running sprint, and what I tracked on `date` (default: today).
 */
export const GET = handle(async (req: Request) => {
  const me = await requireApproved();
  await finishDueSprints();
  const date = new URL(req.url).searchParams.get("date");
  const day = isDate(date) ? date : null;
  const [live, tracked] = await Promise.all([
    db().query(`select ${SPRINT_COLUMNS} from sprints where ended_at is null order by started_at`),
    db().query(
      `select coalesce(sum(minutes), 0)::int as minutes,
              coalesce(array_agg(distinct label) filter (where label <> ''), '{}') as labels,
              count(*)::int as count
       from sprints
       where user_id = $1 and ended_at is not null
         and (started_at at time zone $2)::date = coalesce($3::date, (now() at time zone $2)::date)`,
      [me.id, HUB_TZ, day],
    ),
  ]);
  return {
    live,
    mine: live.find((s) => s.user_id === me.id) ?? null,
    tracked: tracked[0],
    now: new Date().toISOString(),
  };
});

/** Start a focus sprint: { minutes: 5–180, label } */
export const POST = handle(async (req: Request) => {
  const me = await requireApproved();
  const b = await body(req);
  const minutes = Number(b.minutes);
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 180) throw new HttpError(400, "Pick 5 to 180 minutes");
  const label = str(b.label, "What you're working on", { max: 120 });
  await finishDueSprints();
  const rows = await db().query(
    `insert into sprints (user_id, label, planned_minutes) values ($1, $2, $3)
     on conflict (user_id) where ended_at is null do nothing
     returning ${SPRINT_COLUMNS}`,
    [me.id, label, minutes],
  );
  if (!rows[0]) throw new HttpError(409, "You already have a sprint running");
  return { sprint: rows[0] };
});
