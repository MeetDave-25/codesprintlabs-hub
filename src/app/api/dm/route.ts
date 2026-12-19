import { body, handle, HttpError, requireApproved, uuid } from "@/lib/server/auth";
import { db } from "@/lib/server/db";

/** Find or create the DM channel between me and another user. */
export const POST = handle(async (req: Request) => {
  const me = await requireApproved();
  const other = uuid((await body(req)).userId, "user");
  const [target] = await db()`select id from users where id = ${other} and status = 'approved'`;
  if (!target) throw new HttpError(404, "User not found");

  const size = other === me.id ? 1 : 2;
  const [existing] = await db()`
    select c.id from channels c
    where c.is_dm
      and exists (select 1 from channel_members where channel_id = c.id and user_id = ${me.id})
      and exists (select 1 from channel_members where channel_id = c.id and user_id = ${other})
      and (select count(*) from channel_members where channel_id = c.id) = ${size}
    limit 1`;
  if (existing) return { channelId: existing.id };

  const [created] = await db()`
    with c as (insert into channels (is_dm, created_by) values (true, ${me.id}) returning id),
         m as (insert into channel_members (channel_id, user_id)
               select c.id, u from c, unnest(array[${me.id}::uuid, ${other}::uuid]) as u
               group by c.id, u)
    select id from c`;
  return { channelId: created.id };
});
