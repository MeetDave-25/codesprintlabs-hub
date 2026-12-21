import { body, handle, HttpError, requireApproved, requireStaff, str } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { listChannels } from "@/lib/server/lists";

export const GET = handle(async () => ({ channels: await listChannels(await requireApproved()) }));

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
