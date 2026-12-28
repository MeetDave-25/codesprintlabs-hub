import { BADGES, KUDOS_EMOJI, KUDOS_PER_DAY, levelFor, XP_RULES } from "@/lib/gamify";
import { body, handle, HttpError } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { listWebsiteTeam } from "@/lib/server/main-site";
import { hubUserFor, requireWebsiteUser } from "@/lib/server/sso";
import { giveKudos, listKudos, loadGame } from "@/lib/server/team";
import { loadPoints } from "@/lib/server/website-work";

/**
 * Kudos and ranks for codesprintlabs.com. Only the website's server calls this, with a signed
 * ticket naming the logged-in user. The hub stays the single place where kudos and XP live.
 */
export const GET = handle(async (req: Request) => {
  const me = await requireWebsiteUser(req);
  const [game, kudos, team, users, points] = await Promise.all([
    loadGame(me, Infinity), // the website has no live updates: always worked out fresh
    listKudos(),
    listWebsiteTeam(),
    db()`select id, full_name, avatar_color, main_user_id::text as main_id from users where status = 'approved'`,
    loadPoints(me),
  ]);
  const byId = new Map(users.map((u) => [u.id as string, u]));
  const person = (id: string) => ({
    id,
    name: (byId.get(id)?.full_name as string | undefined) || "Someone",
    color: (byId.get(id)?.avatar_color as string | undefined) || "#6a45f5",
  });
  const player = (p: (typeof game.players)[number]) => {
    const l = levelFor(p.xp);
    return {
      ...person(p.user_id),
      xp: p.xp,
      weekXp: p.week_xp,
      streak: p.streak,
      level: l.level,
      levelName: l.name,
      nextLevelXp: l.next,
      progress: l.progress,
      badges: p.badges,
    };
  };
  const mine = game.players.find((p) => p.user_id === me.id);
  const shipper = game.shipper && game.players.find((p) => p.user_id === game.shipper!.user_id);

  return {
    me: { id: me.id, role: me.role },
    mine: mine ? player(mine) : null,
    players: game.players.filter((p) => p.role === "intern").map(player),
    points,
    shipper: shipper ? { ...player(shipper), lastWeekXp: game.shipper!.xp } : null,
    badges: BADGES.map((b) => ({
      id: b.id, emoji: b.emoji, name: b.name, hint: b.hint,
      earnedBy: game.players.filter((p) => p.badges.includes(b.id)).length,
    })),
    rules: XP_RULES,
    kudos: kudos.map((k) => ({ id: k.id, emoji: k.emoji, message: k.message, createdAt: k.created_at, from: person(k.from_user), to: person(k.to_user) })),
    // Teammates are named by their website id: some have never opened the hub yet.
    people: team.filter((p) => p.id !== (byId.get(me.id)?.main_id ?? "")),
    emoji: KUDOS_EMOJI,
    perDay: KUDOS_PER_DAY,
  };
});

/** Give kudos: { to: <website user id>, emoji, message }. */
export const POST = handle(async (req: Request) => {
  const me = await requireWebsiteUser(req);
  const b = await body(req);
  if (typeof b.to !== "string" || !/^\d{1,18}$/.test(b.to)) throw new HttpError(400, "Pick a teammate");
  const target = await hubUserFor(b.to).catch((err) => {
    if (err instanceof HttpError) throw new HttpError(404, "Teammate not found");
    throw err;
  });
  await giveKudos(me, target.id, b);
  return { ok: true };
});
