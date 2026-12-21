import "server-only";
import { isStaff } from "./auth";
import { db, USER_COLUMNS } from "./db";
import { pushConfigured } from "./push";
import { withDefaults } from "../notify";
import type { Profile } from "../types";

/** Everyone approved sees approved members; mentors/admins also see pending & blocked accounts.
 *  Email addresses are personal: interns only get their own. */
export async function listUsers(me: Profile) {
  const cols = `${USER_COLUMNS}, (main_user_id is not null) as linked`;
  const rows = isStaff(me)
    ? await db().query(`select ${cols} from users order by full_name`)
    : await db().query(`select ${cols} from users where status = 'approved' order by full_name`);
  if (!isStaff(me)) for (const u of rows) if (u.id !== me.id) u.email = "";
  return rows;
}

/** Public channels + the DMs I'm part of (with their members and latest message, for the inbox). */
export async function listChannels(me: Profile) {
  return db().query(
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
}

/** My notification settings, the public push key, and how many of my devices get pushes. */
export async function notificationSettings(me: Profile) {
  const [row] = await db()`
    select notify_prefs, (select count(*)::int from push_subscriptions where user_id = ${me.id}) as devices
    from users where id = ${me.id}`;
  return {
    prefs: withDefaults(row?.notify_prefs),
    devices: (row?.devices as number | undefined) ?? 0,
    vapidKey: pushConfigured() ? (process.env.VAPID_PUBLIC_KEY ?? null) : null,
  };
}
