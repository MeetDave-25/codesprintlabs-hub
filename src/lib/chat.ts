import "server-only";
import { HttpError } from "./auth";
import { db } from "./db";

/** Columns for a message as the client sees it (deleted messages lose their body). */
export const MESSAGE_COLUMNS = `id, channel_id, user_id,
  case when deleted_at is null then body else '' end as body,
  created_at, edited_at, (deleted_at is not null) as deleted, updated_at`;

/** SQL condition: channel `col` is visible to user $1 (public channel, or a DM they're in). */
export const CAN_SEE_CHANNEL = (col: string) => `exists (
  select 1 from channels c where c.id = ${col}
    and (not c.is_dm or exists (select 1 from channel_members m where m.channel_id = c.id and m.user_id = $1)))`;

export async function assertChannelAccess(userId: string, channelId: string) {
  const rows = await db().query(`select 1 where ${CAN_SEE_CHANNEL("$2::uuid")}`, [userId, channelId]);
  if (!rows[0]) throw new HttpError(404, "Channel not found");
}
