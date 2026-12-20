import { handle, requireApproved } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { SPRINT_COLUMNS } from "@/lib/server/sprints";

/** Stop my running sprint early. The minutes focused so far count; under a minute is discarded. */
export const DELETE = handle(async () => {
  const me = await requireApproved();
  const rows = await db().query(
    `with s as (
       select id, least(planned_minutes, floor(extract(epoch from now() - started_at) / 60))::int as m
       from sprints where user_id = $1 and ended_at is null
     ), ended as (
       update sprints set ended_at = now(), minutes = s.m from s where sprints.id = s.id and s.m >= 1
       returning ${SPRINT_COLUMNS.split(", ").map((c) => `sprints.${c}`).join(", ")}
     ), dropped as (
       delete from sprints using s where sprints.id = s.id and s.m < 1 returning sprints.id
     )
     select * from ended`,
    [me.id],
  );
  return { sprint: rows[0] ?? null };
});
