import { body, handle, HttpError, requireApproved, str, UUID_RE, uuid } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { notifyKudos, safely } from "@/lib/server/push";
import { after } from "next/server";
import { KUDOS_EMOJI, KUDOS_PER_DAY as PER_DAY } from "@/lib/gamify";

/** GET ?user=<id> — the kudos wall (latest 60), or kudos one person received. */
export const GET = handle(async (req: Request) => {
  await requireApproved();
  const user = new URL(req.url).searchParams.get("user");
  if (user && !UUID_RE.test(user)) throw new HttpError(400, "Invalid user");
  const rows = await db().query(
    `select k.id, k.from_user, k.to_user, k.emoji, k.message, k.created_at from kudos k
     join users f on f.id = k.from_user and f.status = 'approved'
     join users t on t.id = k.to_user and t.status = 'approved'
     where ($1::uuid is null or k.to_user = $1)
     order by k.created_at desc limit 60`,
    [user],
  );
  return { kudos: rows };
});

/** Give kudos: { to, emoji, message }. Up to 5 a day, never to yourself. */
export const POST = handle(async (req: Request) => {
  const me = await requireApproved();
  const b = await body(req);
  const to = uuid(b.to, "teammate");
  if (to === me.id) throw new HttpError(400, "Kudos are for your teammates 🙂");
  if (typeof b.emoji !== "string" || !(KUDOS_EMOJI as readonly string[]).includes(b.emoji)) {
    throw new HttpError(400, "Pick an emoji");
  }
  const message = str(b.message, "Message", { required: true, max: 280 });
  const [target] = await db()`select id from users where id = ${to} and status = 'approved'`;
  if (!target) throw new HttpError(404, "Teammate not found");
  // One transaction, locked per giver: many requests at once still can't go past the daily limit.
  const sql = db();
  const [, inserted] = await sql.transaction([
    sql`select pg_advisory_xact_lock(hashtext(${`kudos:${me.id}`}))`,
    sql`
      insert into kudos (from_user, to_user, emoji, message)
      select ${me.id}, ${to}, ${b.emoji}, ${message}
      where (select count(*) from kudos where from_user = ${me.id} and created_at > now() - interval '1 day') < ${PER_DAY}
      returning id, from_user, to_user, emoji, message, created_at`,
  ]);
  const k = inserted[0];
  if (!k) throw new HttpError(429, `You can give ${PER_DAY} kudos a day. Try again tomorrow.`);
  after(safely(() => notifyKudos(me, to, b.emoji as string, message)));
  return { kudos: k };
});
