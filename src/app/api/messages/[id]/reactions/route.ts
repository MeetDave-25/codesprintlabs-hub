import { body, handle, HttpError, requireApproved, uuid } from "@/lib/server/auth";
import { REACTIONS } from "@/lib/gamify";
import { visibleMessage } from "@/lib/server/chat";
import { db } from "@/lib/server/db";
import { assertActionRate } from "@/lib/server/rate-limit";

/** Toggle my reaction on a message. The message re-syncs live with its new reaction list. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/messages/[id]/reactions">) => {
  const me = await requireApproved();
  const id = uuid((await ctx.params).id);
  const emoji = (await body<{ emoji?: unknown }>(req)).emoji;
  if (typeof emoji !== "string" || !(REACTIONS as readonly string[]).includes(emoji)) {
    throw new HttpError(400, "Unsupported reaction");
  }
  await visibleMessage(me.id, id);
  await assertActionRate("reaction", me.id, 40, 30);
  const removed = await db()`
    delete from message_reactions where message_id = ${id} and user_id = ${me.id} and emoji = ${emoji} returning 1`;
  if (!removed[0]) {
    await db()`insert into message_reactions (message_id, user_id, emoji) values (${id}, ${me.id}, ${emoji})
               on conflict do nothing`;
  }
  return { reacted: !removed[0] };
});
