import "server-only";
import webpush from "web-push";
import type { NotifyKey, PushPayload } from "@/lib/notify";
import type { Profile } from "@/lib/types";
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

/** New chat message: DM → the other person; channel → everyone else. */
export async function notifyMessage(me: Profile, channelId: string, text: string) {
  const [ch] = await db()`
    select c.is_dm, c.name, coalesce(array_agg(m.user_id) filter (where m.user_id is not null), '{}') as members
    from channels c left join channel_members m on m.channel_id = c.id
    where c.id = ${channelId} group by c.id`;
  if (!ch) return;
  const url = `/hub/c/${channelId}`;
  if (ch.is_dm) {
    const to = (ch.members as string[]).filter((id) => id !== me.id);
    await pushTo(to, "dms", { title: me.full_name, body: text, url, tag: `chat-${channelId}` });
  } else {
    const rows = await db()`select id from users where status = 'approved' and id <> ${me.id}`;
    await pushTo(rows.map((r) => r.id as string), "channels", {
      title: `#${ch.name} · ${me.full_name}`,
      body: text,
      url,
      tag: `chat-${channelId}`,
    });
  }
}

/** New daily report → mentors and admins. */
export async function notifyReport(me: Profile, r: { hours: number; completed: string[]; in_progress: string[]; blockers: string }) {
  const rows = await db()`select id from users where status = 'approved' and role in ('admin', 'mentor') and id <> ${me.id}`;
  const parts = [`${r.hours} h`, `${r.completed.length} done`, `${r.in_progress.length} in progress`];
  if (r.blockers) parts.push(`⚠ blocker: ${r.blockers}`);
  await pushTo(rows.map((x) => x.id as string), "reports", {
    title: `📝 ${me.full_name} submitted a daily report`,
    body: parts.join(" · "),
    url: "/hub/dashboard",
    tag: `report-${me.id}`,
  });
}

/** Report comment → the report's owner, plus everyone else who commented on it. */
export async function notifyComment(me: Profile, reportId: string, text: string) {
  const [r] = await db()`
    select r.user_id, array(select distinct user_id from report_comments where report_id = r.id) as commenters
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
