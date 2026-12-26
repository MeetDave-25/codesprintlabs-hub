import "server-only";
import webpush from "web-push";
import { moodEmoji } from "@/lib/gamify";
import type { NotifyKey, PushPayload } from "@/lib/notify";
import type { Profile } from "@/lib/types";
import { mentionedIds, plainText } from "./chat";
import { db } from "./db";

let configured: boolean | null = null;

/** Web Push needs a VAPID key pair (npx web-push generate-vapid-keys). Without it, pushes are skipped. */
export function pushConfigured() {
  if (configured === null) {
    const pub = process.env.VAPID_PUBLIC_KEY;
    const priv = process.env.VAPID_PRIVATE_KEY;
    configured = !!(pub && priv);
    if (configured) webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://www.codesprintlabs.com", pub!, priv!);
  }
  return configured;
}

const clip = (s: string, n = 160) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Push to every device of these users who want `kind` notifications.
 * Best-effort: dead subscriptions (browser uninstalled / permission revoked) are removed.
 */
export async function pushTo(userIds: string[], kind: NotifyKey | null, payload: PushPayload) {
  if (!userIds.length || !pushConfigured()) return;
  const subs = await db().query(
    `select s.id, s.endpoint, s.p256dh, s.auth from push_subscriptions s
     join users u on u.id = s.user_id
     where s.user_id = any($1::uuid[]) and u.status = 'approved'
       and ($2::text is null or coalesce((u.notify_prefs ->> $2)::boolean, true))`,
    [userIds, kind],
  );
  const body = JSON.stringify({ ...payload, title: clip(payload.title, 80), body: clip(payload.body) });
  const dead: string[] = [];
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, {
          TTL: 60 * 60 * 24,
          urgency: "high",
        });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) dead.push(s.id);
        else console.error("push failed", status ?? err);
      }
    }),
  );
  if (dead.length) await db().query(`delete from push_subscriptions where id = any($1::uuid[])`, [dead]);
}

/** Run a notification job after the response is sent; never let it break the request. */
export function safely(job: () => Promise<unknown>) {
  return async () => {
    try {
      await job();
    } catch (err) {
      console.error("notification failed", err);
    }
  };
}

// ---------- What triggers a notification --------------------------------

/**
 * New chat message.
 *  - @mentioned people get a "mentions" push (and not the generic one).
 *  - Thread reply → people in that thread (its starter + repliers), as "mentions".
 *  - Otherwise: DM → the other person ("dms"); channel → everyone else ("channels").
 */
export async function notifyMessage(me: Profile, channelId: string, raw: string, parentId: string | null = null) {
  const [ch] = await db()`
    select c.is_dm, c.name, coalesce(array_agg(m.user_id) filter (where m.user_id is not null), '{}') as members
    from channels c left join channel_members m on m.channel_id = c.id
    where c.id = ${channelId} group by c.id`;
  if (!ch) return;
  const text = await plainText(raw);
  const url = `/hub/c/${channelId}${parentId ? `?thread=${parentId}` : ""}`;
  const where = ch.is_dm ? me.full_name : `#${ch.name}`;
  // Only people who can see this conversation.
  const audience: string[] = ch.is_dm
    ? (ch.members as string[])
    : (await db()`select id from users where status = 'approved'`).map((r) => r.id as string);
  const canSee = new Set(audience.filter((id) => id !== me.id));

  const mentioned = mentionedIds(raw).filter((id) => canSee.has(id));
  if (mentioned.length) {
    await pushTo(mentioned, "mentions", {
      title: `@ ${me.full_name} mentioned you${ch.is_dm ? "" : ` in ${where}`}`,
      body: text,
      url,
      tag: `mention-${parentId ?? channelId}`,
    });
  }
  const skip = new Set(mentioned);

  if (parentId) {
    const [t] = await db()`
      select array_remove(array_agg(distinct x.user_id), null) as people from (
        select user_id from messages where id = ${parentId}
        union all select user_id from messages where parent_id = ${parentId} and deleted_at is null) x`;
    const to = ((t?.people ?? []) as string[]).filter((id) => canSee.has(id) && !skip.has(id));
    await pushTo(to, "mentions", {
      title: `↩ ${me.full_name} replied in a thread${ch.is_dm ? "" : ` in ${where}`}`,
      body: text,
      url,
      tag: `thread-${parentId}`,
    });
    return;
  }

  const rest = [...canSee].filter((id) => !skip.has(id));
  if (ch.is_dm) {
    await pushTo(rest, "dms", { title: me.full_name, body: text, url, tag: `chat-${channelId}` });
  } else {
    await pushTo(rest, "channels", { title: `${where} · ${me.full_name}`, body: text, url, tag: `chat-${channelId}` });
  }
}


/** New daily report → mentors and admins (with a heads-up after several rough days). */
export async function notifyReport(
  me: Profile,
  r: { hours: number; completed: string[]; in_progress: string[]; blockers: string; mood?: number | null },
) {
  const rows = await db()`select id from users where status = 'approved' and role in ('admin', 'mentor') and id <> ${me.id}`;
  const parts = [`${r.hours} h`, `${r.completed.length} done`, `${r.in_progress.length} in progress`];
  if (r.mood) parts.unshift(moodEmoji(r.mood));
  if (r.blockers) parts.push(`⚠ blocker: ${r.blockers}`);
  let title = `📝 ${me.full_name} submitted a daily report`;
  if (r.mood && r.mood <= 2) {
    const recent = await db()`
      select mood from daily_reports where user_id = ${me.id} order by report_date desc limit 3`;
    if (recent.length === 3 && recent.every((x) => x.mood != null && x.mood <= 2)) {
      title = `💛 ${me.full_name} has had 3 rough days in a row`;
      parts.push("Maybe check in with them");
    }
  }
  await pushTo(rows.map((x) => x.id as string), "reports", {
    title,
    body: parts.join(" · "),
    url: "/hub/dashboard",
    tag: `report-${me.id}`,
  });
}

/** Kudos → the person who received them. */
export async function notifyKudos(me: Profile, toUser: string, emoji: string, message: string) {
  await pushTo([toUser], "kudos", {
    title: `${emoji} ${me.full_name} gave you kudos`,
    body: message,
    url: "/hub/team",
    tag: "kudos",
  });
}

/** Sprint finished (sent by whoever ends it, so it also reaches a closed laptop's phone). */
export async function notifySprintDone(userId: string, label: string, minutes: number, appClosed = false) {
  await pushTo([userId], null, {
    title: `⏱ Sprint done: ${minutes} min of focus`,
    body: appClosed ? "The hub was closed for too long, so this one earns no XP. The minutes still count."
      : label ? `“${label}” — nice work. Take a short break.` : "Nice work. Take a short break.",
    url: "/hub",
    tag: "sprint",
  });
}

/** Break during a sprint → mentors and admins, with the reason. */
export async function notifyBreak(me: Profile, reason: string, minutes: number) {
  const rows = await db()`select id from users where status = 'approved' and role in ('admin', 'mentor') and id <> ${me.id}`;
  await pushTo(rows.map((x) => x.id as string), "reports", {
    title: `☕ ${me.full_name} is taking a break`,
    body: `${reason} · ${minutes} min worked so far`,
    url: `/hub/interns/${me.id}`,
    tag: `break-${me.id}`,
  });
}

/** Report comment → the report's owner, plus everyone else who commented on it. */
export async function notifyComment(me: Profile, reportId: string, text: string) {
  const [r] = await db()`
    select r.user_id, array(
             select distinct c.user_id from report_comments c join users u on u.id = c.user_id
             where c.report_id = r.id and u.role in ('admin', 'mentor')) as commenters
    from daily_reports r where r.id = ${reportId}`;
  if (!r) return;
  if (r.user_id !== me.id) {
    await pushTo([r.user_id], "comments", {
      title: `💬 ${me.full_name} commented on your report`,
      body: text,
      url: "/hub/reports",
      tag: `comments-${reportId}`,
    });
  }
  const others = (r.commenters as string[]).filter((id) => id !== me.id && id !== r.user_id);
  await pushTo(others, "comments", {
    title: `💬 ${me.full_name} replied on a report`,
    body: text,
    url: "/hub/dashboard",
    tag: `comments-${reportId}`,
  });
}

/** Task given to someone else → that person. */
export async function notifyTask(me: Profile, task: { assignee_id: string | null; title: string }) {
  if (!task.assignee_id || task.assignee_id === me.id) return;
  await pushTo([task.assignee_id], "tasks", {
    title: `✅ New task from ${me.full_name}`,
    body: task.title,
    url: "/hub/tasks",
    tag: "tasks",
  });
}
