import "server-only";
import { HttpError } from "./auth";
import { db } from "./db";

/**
 * Columns for a message as the client sees it (deleted messages lose their body),
 * with its thread summary and reactions ([{emoji, users[]}], oldest emoji first).
 * Works in plain selects and in `insert/update … returning` on the messages table.
 */
export const MESSAGE_COLUMNS = `messages.id, messages.channel_id, messages.user_id, messages.parent_id,
  case when messages.deleted_at is null then messages.body else '' end as body,
  messages.created_at, messages.edited_at, (messages.deleted_at is not null) as deleted, messages.updated_at,
  (select count(*)::int from messages r where r.parent_id = messages.id and r.deleted_at is null) as reply_count,
  (select max(r.created_at) from messages r where r.parent_id = messages.id and r.deleted_at is null) as last_reply_at,
  coalesce((select array_agg(x.user_id) from (
     select distinct on (r.user_id) r.user_id, r.created_at from messages r
     where r.parent_id = messages.id and r.deleted_at is null and r.user_id is not null
     order by r.user_id, r.created_at desc) x), '{}') as reply_users,
  coalesce((select json_agg(json_build_object('emoji', e.emoji, 'users', e.users) order by e.first)
     from (select emoji, array_agg(user_id order by created_at) as users, min(created_at) as first
           from message_reactions where message_id = messages.id group by emoji) e), '[]'::json) as reactions`;

/** SQL condition: channel `col` is visible to user $1 (public channel, or a DM they're in). */
export const CAN_SEE_CHANNEL = (col: string) => `exists (
  select 1 from channels c where c.id = ${col}
    and (not c.is_dm or exists (select 1 from channel_members m where m.channel_id = c.id and m.user_id = $1)))`;

export async function assertChannelAccess(userId: string, channelId: string) {
  const rows = await db().query(`select 1 where ${CAN_SEE_CHANNEL("$2::uuid")}`, [userId, channelId]);
  if (!rows[0]) throw new HttpError(404, "Channel not found");
}

/** A message the user can see (not deleted), or 404. */
export async function visibleMessage(userId: string, messageId: string) {
  const [m] = await db().query(
    `select id, channel_id, parent_id, user_id from messages
     where id = $2 and deleted_at is null and ${CAN_SEE_CHANNEL("messages.channel_id")}`,
    [userId, messageId],
  );
  if (!m) throw new HttpError(404, "Message not found");
  return m as { id: string; channel_id: string; parent_id: string | null; user_id: string | null };
}

/** Mentions are stored as <@user-uuid> in the message body. */
const MENTION_RE = /<@([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})>/gi;

export function mentionedIds(text: string) {
  return [...new Set([...text.matchAll(MENTION_RE)].map((m) => m[1].toLowerCase()))];
}

/** Message text for a notification: <@id> → @Full Name. */
export async function plainText(text: string) {
  const ids = mentionedIds(text);
  if (!ids.length) return text;
  const rows = await db().query(`select id, full_name from users where id = any($1::uuid[])`, [ids]);
  const names = new Map(rows.map((r) => [r.id as string, r.full_name as string]));
  return text.replace(MENTION_RE, (_, id: string) => `@${names.get(id.toLowerCase()) ?? "someone"}`);
}
