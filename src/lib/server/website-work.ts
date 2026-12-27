import "server-only";
import { HttpError, isStaff } from "./auth";
import { db } from "./db";
import { ENROLLED, mainDb } from "./main-site";
import { HUB_TZ } from "./sprints";
import type { Profile } from "../types";
import { EMPTY_WORK, type PointsRow, type WebsiteTask, type WebsiteTaskStatus, type WebsiteTeam, type WebsiteWork } from "../work";

/**
 * Internship, project team and tasks from codesprintlabs.com. Read-only: tasks are submitted and
 * reviewed on the website; the hub only keeps whether someone chose to share a submission.
 */

const httpUrl = (v: unknown) => (typeof v === "string" && /^https?:\/\//i.test(v) ? v : null);
const taskStatus = (v: unknown): WebsiteTaskStatus => (v === "pending" || v === "approved" || v === "rejected" ? v : "todo");

let ensured = false;
async function ensureUpdates() {
  if (ensured) return;
  try {
    await db()`
      create table if not exists website_updates (
        user_id uuid not null references users(id) on delete cascade,
        submission text not null,
        shared boolean not null,
        created_at timestamptz not null default now(),
        primary key (user_id, submission)
      )`;
  } catch (err) {
    // Two first requests at the same moment: the other one made it.
    if (!["23505", "42P07"].includes((err as { code?: string }).code ?? "")) throw err;
  }
  ensured = true;
}

/** Website id of a hub user, or null when the account isn't connected. */
async function mainUserId(hubId: string): Promise<string | null> {
  const [row] = await db()`select main_user_id::text as id from users where id = ${hubId}`;
  return (row?.id as string | undefined) ?? null;
}

/** Hub accounts by website id, so teammates get their hub colour and a chat button. */
async function hubAccounts() {
  const rows = await db()`select id, main_user_id::text as main_id, avatar_color from users where status = 'approved' and main_user_id is not null`;
  return new Map(rows.map((r) => [r.main_id as string, { id: r.id as string, color: r.avatar_color as string }]));
}

export async function loadWork(me: Profile): Promise<WebsiteWork> {
  if (!process.env.MAIN_DATABASE_URL) return EMPTY_WORK;
  return isStaff(me) ? staffWork() : internWork(me);
}

/**
 * Everyone in an internship who has task points, best first. The total is the one on their website
 * profile; "this week" (from Monday) counts tasks approved this week.
 */
export async function loadPoints(me: Profile): Promise<PointsRow[]> {
  if (!process.env.MAIN_DATABASE_URL) return [];
  const [rows, accounts] = await Promise.all([
    mainDb()`
      with s as (
        select x."studentId" as uid, coalesce(x."pointsAwarded", 0) as p,
               (x."reviewedAt" at time zone 'UTC' at time zone ${HUB_TZ}) >= date_trunc('week', now() at time zone ${HUB_TZ}) as this_week
        from submissions x where x.status = 'approved'
      ), p as (
        select u.id::text as id, coalesce(nullif(trim(u.name), ''), 'Student') as name, coalesce(u."totalPoints", 0)::int as points,
               coalesce(sum(s.p) filter (where s.this_week), 0)::int as week_points,
               count(s.uid)::int as tasks, (count(*) filter (where s.this_week))::int as week_tasks
        from users u left join s on s.uid = u.id::text
        where u.role = 'student' and coalesce(u.status, 'active') = 'active'
          and exists (select 1 from enrollment_requests e where e."userId" = u.id::text and e.status = any(${[...ENROLLED]})
                      and coalesce(e."withdrawalStatus", '') <> 'approved')
        group by u.id
      )
      select *, rank() over (order by points desc)::int as rank, rank() over (order by week_points desc)::int as week_rank
      from p where points > 0 or week_points > 0
      order by points desc, name`,
    hubAccounts(),
  ]);
  return rows.map((r) => {
    const account = accounts.get(r.id);
    return {
      id: r.id, hubId: account?.id ?? null, name: r.name, color: account?.color ?? null, me: account?.id === me.id,
      points: r.points, weekPoints: r.week_points, tasks: r.tasks, weekTasks: r.week_tasks, rank: r.rank, weekRank: r.week_rank,
    };
  });
}

async function teams(onlyFor: string | null): Promise<WebsiteTeam[]> {
  const [rows, accounts] = await Promise.all([
    mainDb()`
      select p.id::text as id, p.title, coalesce(p.description, '') as description, coalesce(p.status, '') as status,
             coalesce(i.title, '') as internship, coalesce(p."techStack", '') as tech, p."repoUrl" as repo,
             to_char(p."dueDate" at time zone ${HUB_TZ}, 'YYYY-MM-DD') as due,
             coalesce((select json_agg(json_build_object('id', m."userId", 'name', coalesce(u.name, 'Student'), 'role', coalesce(m.role, ''))
                                       order by m.id)
                       from internship_project_members m join users u on u.id::text = m."userId"
                       where m."projectId" = p.id), '[]') as members
      from internship_projects p
      left join internships i on i.id::text = p."internshipId"
      where ${onlyFor}::text is null or (
        exists (select 1 from internship_project_members m where m."projectId" = p.id and m."userId" = ${onlyFor}::text)
        and exists (select 1 from enrollment_requests e
                    where e."userId" = ${onlyFor}::text and e."internshipId" = p."internshipId"
                      and e.status = any(${[...ENROLLED]}) and coalesce(e."withdrawalStatus", '') <> 'approved'))
      order by (p.status = 'completed'), p.id`,
    hubAccounts(),
  ]);
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    status: r.status,
    internship: r.internship,
    techStack: r.tech,
    repoUrl: httpUrl(r.repo),
    due: r.due,
    members: (r.members as { id: string; name: string; role: string }[]).map((m) => ({
      name: m.name,
      role: m.role,
      hubId: accounts.get(m.id)?.id ?? null,
      color: accounts.get(m.id)?.color ?? null,
    })),
  }));
}

async function internWork(me: Profile): Promise<WebsiteWork> {
  const id = await mainUserId(me.id);
  if (!id) return EMPTY_WORK;
  await ensureUpdates();
  const enrolled = [...ENROLLED];

  const [internships, myTeams, tasks, answers] = await Promise.all([
    mainDb()`
      select distinct on (e."internshipId") e."internshipId" as id, coalesce(i.title, e."internshipTitle", 'Internship') as title,
             coalesce(i.domain, e."internshipDomain", '') as domain, coalesce(i.location, '') as location, e.status,
             to_char(e."startDate" at time zone 'UTC' at time zone ${HUB_TZ}, 'YYYY-MM-DD') as start,
             to_char(coalesce(e."endDate", e."plannedEndDate") at time zone 'UTC' at time zone ${HUB_TZ}, 'YYYY-MM-DD') as "end"
      from enrollment_requests e left join internships i on i.id::text = e."internshipId"
      where e."userId" = ${id} and e.status = any(${enrolled}) and coalesce(e."withdrawalStatus", '') <> 'approved'
      order by e."internshipId", e.created_at desc`,
    teams(id),
    mainDb()`
      select t.id::text as id, t.title, coalesce(t.description, '') as description, coalesce(t.points, 0) as points,
             t."dayNumber" as day, to_char(t."dueDate", 'YYYY-MM-DD') as due, coalesce(i.title, '') as internship, p.title as team,
             s.id::text as submission_id, s.status, s."pointsAwarded" as marks, coalesce(s.feedback, '') as feedback, s."githubLink" as link,
             to_char(s."submittedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as submitted_at
      from tasks t
      left join internships i on i.id::text = t."internshipId"
      left join internship_projects p on p.id = t."projectId"
      left join lateral (
        select * from submissions x where x."taskId" = t.id::text and x."studentId" = ${id}
        order by x."submittedAt" desc nulls last, x.created_at desc limit 1
      ) s on true
      where t."isActive" = true
        and exists (select 1 from enrollment_requests e
                    where e."userId" = ${id} and e."internshipId" = t."internshipId"
                      and e.status = any(${enrolled}) and coalesce(e."withdrawalStatus", '') <> 'approved')
        and (t."projectId" is null or exists (
          select 1 from internship_project_members m where m."projectId" = t."projectId" and m."userId" = ${id}))
      order by t."dayNumber" asc nulls last, t.id`,
    db()`select submission, shared from website_updates where user_id = ${me.id}`,
  ]);
  const shared = new Map(answers.map((a) => [a.submission as string, a.shared as boolean]));

  return {
    linked: true,
    internships: internships as WebsiteWork["internships"],
    teams: myTeams,
    tasks: tasks.map((t): WebsiteTask => ({
      id: t.id,
      title: t.title,
      description: t.description,
      points: Number(t.points) || 0,
      day: t.day,
      due: t.due,
      internship: t.internship,
      team: t.team,
      status: taskStatus(t.status),
      marks: t.status === "approved" ? Number(t.marks) || 0 : null,
      feedback: t.feedback,
      link: httpUrl(t.link),
      submittedAt: t.submitted_at,
      shared: t.submission_id ? (shared.get(submissionKey(t.submission_id, t.submitted_at)) ?? null) : null,
    })),
    submissions: [],
  };
}

async function staffWork(): Promise<WebsiteWork> {
  const [allTeams, rows, accounts] = await Promise.all([
    teams(null),
    mainDb()`
      select s.id::text as id, s."studentId" as student, coalesce(u.name, s."studentName", 'Student') as name,
             coalesce(t.title, s."taskTitle", 'Task') as task, coalesce(i.title, '') as internship, s.status,
             s."pointsAwarded" as marks, s."githubLink" as link,
             to_char(s."submittedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as submitted_at
      from submissions s
      left join users u on u.id::text = s."studentId"
      left join tasks t on t.id::text = s."taskId"
      left join internships i on i.id::text = t."internshipId"
      order by s."submittedAt" desc nulls last, s.id desc
      limit 50`,
    hubAccounts(),
  ]);
  return {
    linked: true,
    internships: [],
    teams: allTeams,
    tasks: [],
    submissions: rows.map((r) => ({
      id: r.id,
      name: r.name,
      hubId: accounts.get(r.student)?.id ?? null,
      color: accounts.get(r.student)?.color ?? null,
      task: r.task,
      internship: r.internship,
      status: taskStatus(r.status),
      marks: r.status === "approved" ? Number(r.marks) || 0 : null,
      link: httpUrl(r.link),
      submittedAt: r.submitted_at,
    })),
  };
}

/** Sending a task again after "needs changes" keeps the row but moves its date, so we ask again. */
const submissionKey = (id: string, submittedAt: string | null) => `${id}@${submittedAt ?? ""}`;

/**
 * The answer to "share this with the team?" for my latest submission of a website task.
 * Sharing posts once in #daily-reports as me, and adds the task to today's report if there is one.
 */
export async function answerUpdate(me: Profile, input: { taskId: unknown; share: unknown; note?: unknown }) {
  if (typeof input.taskId !== "string" || !/^\d{1,18}$/.test(input.taskId)) throw new HttpError(400, "Invalid task");
  if (typeof input.share !== "boolean") throw new HttpError(400, "Choose whether to share");
  const note = typeof input.note === "string" ? input.note.trim().slice(0, 500) : "";
  const id = await mainUserId(me.id);
  if (!id) throw new HttpError(404, "Your hub account isn't connected to codesprintlabs.com");

  const [[sub]] = await Promise.all([
    mainDb()`
      select s.id::text as id, s.status, coalesce(t.title, s."taskTitle", 'a task') as title, coalesce(i.title, '') as internship,
             to_char(s."submittedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as submitted_at
      from submissions s
      left join tasks t on t.id::text = s."taskId"
      left join internships i on i.id::text = t."internshipId"
      where s."taskId" = ${input.taskId} and s."studentId" = ${id}
      order by s."submittedAt" desc nulls last, s.created_at desc limit 1`,
    ensureUpdates(),
  ]);
  if (!sub) throw new HttpError(404, "Submit this task on codesprintlabs.com first");
  const key = submissionKey(sub.id, sub.submitted_at);

  if (!input.share) {
    await db()`insert into website_updates (user_id, submission, shared) values (${me.id}, ${key}, false) on conflict do nothing`;
    return { shared: false, inReport: false };
  }
  if (sub.status === "rejected") throw new HttpError(400, "This task needs changes first");

  const text = [
    `📤 ${sub.status === "approved" ? "Completed" : "Submitted"} a task: ${sub.title}`,
    sub.internship,
    note && `\n${note}`,
  ].filter(Boolean).join("\n");
  // One statement: the answer and the message are saved together, and only the first "share" posts.
  const [posted] = await db()`
    with ch as (select id from channels where name = 'daily-reports' and not is_dm limit 1),
         claim as (
           insert into website_updates (user_id, submission, shared)
           select ${me.id}::uuid, ${key}, true from ch
           on conflict (user_id, submission) do update set shared = true, created_at = now() where not website_updates.shared
           returning 1),
         msg as (
           insert into messages (channel_id, user_id, body)
           select ch.id, ${me.id}::uuid, ${text.slice(0, 4000)} from ch, claim returning 1)
    select (select count(*) from ch)::int as channels`;
  if (!posted.channels) throw new HttpError(503, "The #daily-reports channel is missing");

  const title = String(sub.title).trim().slice(0, 300);
  await db()`
    update daily_reports set completed = array_append(completed, ${title}::text)
    where user_id = ${me.id} and report_date = (now() at time zone ${HUB_TZ})::date
      and not (${title}::text = any(completed)) and coalesce(array_length(completed, 1), 0) < 50`;
  const [report] = await db()`
    select 1 from daily_reports where user_id = ${me.id} and report_date = (now() at time zone ${HUB_TZ})::date`;
  return { shared: true, inReport: !!report };
}
