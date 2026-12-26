import { handle, requireApproved } from "@/lib/server/auth";
import { CAN_SEE_CHANNEL, MESSAGE_COLUMNS } from "@/lib/server/chat";
import { db } from "@/lib/server/db";
import { sprintSeen } from "@/lib/server/sprints";

/**
 * Polling endpoint for "live" chat: every message created, edited or deleted
 * after ?since=ISO in channels I can see. Returns `now` to use as the next cursor.
 */
export const GET = handle(async (req: Request) => {
  const me = await requireApproved();
  await sprintSeen(me.id).catch(() => {}); // the hub is open, just without the live stream
  const since = new URL(req.url).searchParams.get("since");
  const [{ now }] = await db()`select now() as now`;
  if (!since || Number.isNaN(Date.parse(since))) return { messages: [], now };

  const rows = await db().query(
    `select ${MESSAGE_COLUMNS} from messages
     where updated_at > $2::timestamptz - interval '3 seconds' and ${CAN_SEE_CHANNEL("messages.channel_id")}
     order by updated_at limit 500`,
    [me.id, since],
  );
  return { messages: rows, now };
});
