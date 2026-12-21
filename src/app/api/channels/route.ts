import { body, handle, HttpError, requireApproved, requireStaff, str } from "@/lib/server/auth";
import { db } from "@/lib/server/db";

/** Public channels + the DMs I'm part of (with their members and latest message, for the inbox). */
export const GET = handle(async () => {
  const me = await requireApproved();
  const rows = await db().query(
    `select c.id, c.name, c.description, c.is_dm, c.created_at,
            coalesce((select json_agg(json_build_object('user_id', m.user_id))
                      from channel_members m where m.channel_id = c.id), '[]') as channel_members,
            (select json_build_object('user_id', x.user_id, 'body', left(x.body, 200), 'created_at', x.created_at)
             from messages x where x.channel_id = c.id and x.parent_id is null and x.deleted_at is null
             order by x.created_at desc limit 1) as last
     from channels c
     where not c.is_dm or exists (select 1 from channel_members m where m.channel_id = c.id and m.user_id = $1)
     order by c.is_dm, c.name`,
    [me.id],
  );
  return { channels: rows };
});

export const POST = handle(async (req: Request) => {
  const me = await requireStaff();
  const b = await body(req);
  const name = str(b.name, "Name", { required: true, max: 40 }).toLowerCase().replace(/\s+/g, "-");
  const description = str(b.description, "Description", { max: 200 });
  if (!/^[a-z0-9][a-z0-9_-]{1,40}$/.test(name)) {
    throw new HttpError(400, "Use 2–40 lowercase letters, numbers, - or _");
  }
  const rows = await db()`
    insert into channels (name, description, created_by) values (${name}, ${description}, ${me.id})
    on conflict (name) do nothing returning id, name, description, is_dm, created_at`;
  if (!rows[0]) throw new HttpError(409, "A channel with that name already exists");
  return { channel: { ...rows[0], channel_members: [] } };
});
