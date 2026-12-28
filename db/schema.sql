-- =====================================================================
-- CodeSprintLabs Hub — PostgreSQL schema (Neon)
-- Run with:  npm run db:migrate      (safe to run more than once)
-- =====================================================================

do $$ begin
  create type user_role     as enum ('intern', 'mentor', 'admin');
exception when duplicate_object then null; end $$;
do $$ begin
  create type user_status   as enum ('pending', 'approved', 'rejected');
exception when duplicate_object then null; end $$;
do $$ begin
  create type task_status   as enum ('todo', 'in_progress', 'done', 'removed');
exception when duplicate_object then null; end $$;
do $$ begin
  create type task_priority as enum ('low', 'medium', 'high');
exception when duplicate_object then null; end $$;

-- ---------- Users ----------------------------------------------------
create table if not exists users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null,
  password_hash text not null,
  full_name     text not null,
  role          user_role   not null default 'intern',
  status        user_status not null default 'pending',
  title         text not null default '',          -- e.g. "Web Dev Intern – Batch 3"
  avatar_color  text not null default '#6a45f5',
  created_at    timestamptz not null default now()
);
create unique index if not exists users_email_key on users (lower(email));

-- Link to the main website (codesprintlabs.com) account. Access is granted from there.
alter table users add column if not exists main_user_id    bigint;
alter table users add column if not exists main_checked_at timestamptz;
create unique index if not exists users_main_user_id_key on users (main_user_id);

-- ---------- Channels & messages --------------------------------------
create table if not exists channels (
  id          uuid primary key default gen_random_uuid(),
  name        text unique,                          -- null for DMs
  description text not null default '',
  is_dm       boolean not null default false,
  created_by  uuid references users (id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint channel_name_format check (is_dm or name ~ '^[a-z0-9][a-z0-9_-]{1,40}$')
);

create table if not exists channel_members (       -- DM participants
  channel_id uuid references channels (id) on delete cascade,
  user_id    uuid references users (id) on delete cascade,
  primary key (channel_id, user_id)
);

create table if not exists messages (
  id         uuid primary key default gen_random_uuid(),
  channel_id uuid not null references channels (id) on delete cascade,
  user_id    uuid references users (id) on delete cascade,      -- null = bot
  body       text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  edited_at  timestamptz,
  deleted_at timestamptz,                                       -- soft delete so clients can sync it
  updated_at timestamptz not null default now()                 -- drives polling sync
);
create index if not exists messages_channel_created_idx on messages (channel_id, created_at desc);
create index if not exists messages_updated_idx on messages (updated_at);

-- ---------- Daily reports --------------------------------------------
create table if not exists daily_reports (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references users (id) on delete cascade,
  report_date  date not null,
  hours        numeric(4, 2) not null check (hours >= 0 and hours <= 24),
  completed    text[] not null default '{}',   -- tasks finished
  in_progress  text[] not null default '{}',   -- still working on / next
  removed      text[] not null default '{}',   -- dropped / removed / cancelled
  blockers     text not null default '',
  notes        text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, report_date)
);
create index if not exists daily_reports_date_idx on daily_reports (report_date desc);

create table if not exists report_comments (
  id         uuid primary key default gen_random_uuid(),
  report_id  uuid not null references daily_reports (id) on delete cascade,
  user_id    uuid not null references users (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists report_comments_report_idx on report_comments (report_id);

-- ---------- Tasks ----------------------------------------------------
create table if not exists tasks (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 1 and 200),
  description text not null default '',
  status      task_status   not null default 'todo',
  priority    task_priority not null default 'medium',
  assignee_id uuid references users (id) on delete set null,
  created_by  uuid references users (id) on delete set null,
  due_date    date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists tasks_assignee_idx on tasks (assignee_id);

-- ---------- Notifications --------------------------------------------
-- What each person wants to be notified about (missing keys = on).
alter table users add column if not exists notify_prefs jsonb not null default '{}'::jsonb;

-- Browsers / phones that receive Web Push notifications (one row per device).
create table if not exists push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references users (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on push_subscriptions (user_id);

-- ---------- Chat: threads, reactions, presence -----------------------
alter table messages add column if not exists parent_id uuid references messages (id) on delete cascade;
create index if not exists messages_parent_idx on messages (parent_id, created_at);

create table if not exists message_reactions (
  message_id uuid not null references messages (id) on delete cascade,
  user_id    uuid not null references users (id) on delete cascade,
  emoji      text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

-- Who has the hub open (refreshed by the live stream's heartbeat).
create table if not exists presence (
  user_id   uuid primary key references users (id) on delete cascade,
  last_seen timestamptz not null default now()
);

-- ---------- Sprint Mode (focus timer) --------------------------------
create table if not exists sprints (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references users (id) on delete cascade,
  label           text not null default '' check (char_length(label) <= 120),
  planned_minutes int  not null check (planned_minutes between 5 and 180),
  started_at      timestamptz not null default now(),
  ended_at        timestamptz,
  minutes         int check (minutes >= 0)          -- focused minutes, set when it ends
);
create index if not exists sprints_user_idx on sprints (user_id, started_at desc);
create unique index if not exists sprints_one_running on sprints (user_id) where ended_at is null;

-- ---------- Team Pulse (mood + confidence with each report) -----------
alter table daily_reports add column if not exists mood smallint check (mood between 1 and 5);
alter table daily_reports add column if not exists confidence smallint check (confidence between 1 and 5);

-- ---------- Kudos -----------------------------------------------------
create table if not exists kudos (
  id         uuid primary key default gen_random_uuid(),
  from_user  uuid not null references users (id) on delete cascade,
  to_user    uuid not null references users (id) on delete cascade,
  emoji      text not null check (char_length(emoji) between 1 and 16),
  message    text not null check (char_length(message) between 1 and 280),
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);
create index if not exists kudos_to_idx on kudos (to_user, created_at desc);
create index if not exists kudos_created_idx on kudos (created_at desc);

-- ---------- Sign-in protection ---------------------------------------
-- Failed sign-ins, to slow down password guessing (per email and per IP address).
create table if not exists login_failures (
  id         bigserial primary key,
  email      text not null,
  ip         text not null,
  created_at timestamptz not null default now()
);
create index if not exists login_failures_email_idx on login_failures (email, created_at);
create index if not exists login_failures_ip_idx on login_failures (ip, created_at);

-- ---------- Triggers -------------------------------------------------
create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists daily_reports_touch on daily_reports;
create trigger daily_reports_touch before update on daily_reports
  for each row execute function touch_updated_at();
drop trigger if exists tasks_touch on tasks;
create trigger tasks_touch before update on tasks
  for each row execute function touch_updated_at();
-- When a task was ticked off. Later edits don't move it, so XP earned for it stays on its day.
alter table tasks add column if not exists done_at timestamptz;
create or replace function stamp_done_at() returns trigger language plpgsql as $$
begin
  if new.status <> 'done' then
    new.done_at := null;
  elsif tg_op = 'UPDATE' and old.status = 'done' then
    new.done_at := coalesce(old.done_at, old.updated_at);
  else
    new.done_at := now();
  end if;
  return new;
end $$;
drop trigger if exists tasks_done_at on tasks;
create trigger tasks_done_at before insert or update on tasks
  for each row execute function stamp_done_at();
drop trigger if exists messages_touch on messages;
create trigger messages_touch before update on messages
  for each row execute function touch_updated_at();

-- Post a summary into #daily-reports when a report is first submitted (standup-bot style).
create or replace function post_report_to_channel() returns trigger language plpgsql as $$
declare
  cid uuid;
  who text;
  txt text;
begin
  select id into cid from channels where name = 'daily-reports';
  if cid is null then return new; end if;
  select full_name into who from users where id = new.user_id;

  txt := '📋 ' || who || ' submitted the report for ' || to_char(new.report_date, 'Dy, DD Mon YYYY')
      || ' — ' || trim(trailing '.' from trim(trailing '0' from new.hours::text)) || ' h';
  if coalesce(array_length(new.completed, 1), 0) > 0 then
    txt := txt || E'\n✅ Completed: ' || array_to_string(new.completed, ', ');
  end if;
  if coalesce(array_length(new.in_progress, 1), 0) > 0 then
    txt := txt || E'\n🔄 In progress: ' || array_to_string(new.in_progress, ', ');
  end if;
  if coalesce(array_length(new.removed, 1), 0) > 0 then
    txt := txt || E'\n🗑️ Removed: ' || array_to_string(new.removed, ', ');
  end if;
  if new.blockers <> '' then
    txt := txt || E'\n⛔ Blockers: ' || new.blockers;
  end if;

  insert into messages (channel_id, user_id, body) values (cid, null, left(txt, 4000));
  return new;
end $$;

drop trigger if exists daily_reports_post on daily_reports;
create trigger daily_reports_post after insert on daily_reports
  for each row execute function post_report_to_channel();

-- ---------- Real-time events -----------------------------------------
-- Every change is announced on the `hub_events` channel (pg_notify). The
-- /api/live stream LISTENs and pushes it to open browsers instantly.
create or replace function notify_message() returns trigger language plpgsql as $$
begin
  perform pg_notify('hub_events', json_build_object('t', 'message', 'id', new.id, 'c', new.channel_id)::text);
  return null;
end $$;

drop trigger if exists messages_notify on messages;
create trigger messages_notify after insert or update on messages
  for each row execute function notify_message();

-- Statement-level "something changed" pings: clients re-fetch what they show.
-- Row-level on purpose: a statement that changes nothing (e.g. "finish due sprints" when none
-- are due, run on every heartbeat) must not wake every open app. Postgres sends one notice per
-- transaction even when many rows change (identical payloads are merged).
-- "u" says whose data changed, so interns' hubs aren't told to reload for other people's reports and tasks.
create or replace function notify_kind() returns trigger language plpgsql as $$
declare
  a jsonb := to_jsonb(old);
  b jsonb := to_jsonb(new);
  who jsonb := '[]';
  ev jsonb := jsonb_build_object('t', tg_argv[0]);
begin
  if tg_table_name = 'channels' and coalesce(b, a) ->> 'is_dm' = 'true' then
    return null; -- a direct message: channel_members tells the two people in it
  elsif tg_table_name = 'tasks' then
    who := jsonb_build_array(a -> 'assignee_id', a -> 'created_by', b -> 'assignee_id', b -> 'created_by');
  elsif tg_table_name = 'kudos' then
    who := jsonb_build_array(coalesce(b, a) -> 'from_user', coalesce(b, a) -> 'to_user');
  elsif tg_table_name = 'report_comments' then
    who := jsonb_build_array((select user_id from daily_reports where id = (coalesce(b, a) ->> 'report_id')::uuid));
    if who = '[null]' then return null; end if; -- the whole report was deleted, which is announced already
    ev := ev || '{"xp": false}';
  elsif tg_table_name in ('daily_reports', 'sprints', 'channel_members') then
    who := jsonb_build_array(coalesce(b, a) -> 'user_id');
  end if;
  who := (select jsonb_agg(distinct x) from jsonb_array_elements(who) x where x <> 'null');
  if who is not null then ev := ev || jsonb_build_object('u', who); end if;
  perform pg_notify('hub_events', ev::text);
  return null;
end $$;

drop trigger if exists tasks_notify on tasks;
create trigger tasks_notify after insert or update or delete on tasks
  for each row execute function notify_kind('tasks');
drop trigger if exists daily_reports_notify on daily_reports;
create trigger daily_reports_notify after insert or update or delete on daily_reports
  for each row execute function notify_kind('reports');
drop trigger if exists report_comments_notify on report_comments;
create trigger report_comments_notify after insert or update or delete on report_comments
  for each row execute function notify_kind('reports');
drop trigger if exists channels_notify on channels;
create trigger channels_notify after insert or update or delete on channels
  for each row execute function notify_kind('channels');
drop trigger if exists channel_members_notify on channel_members;
create trigger channel_members_notify after insert or update or delete on channel_members
  for each row execute function notify_kind('channels');
-- A reaction, or a reply added/removed, touches the parent message so it re-syncs live
-- (new reaction list / reply count) through messages_notify.
create or replace function bump_message() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'message_reactions' then
    update messages set updated_at = now() where id = coalesce(new.message_id, old.message_id);
  elsif new.parent_id is not null then
    update messages set updated_at = now() where id = new.parent_id;
  end if;
  return null;
end $$;

drop trigger if exists message_reactions_bump on message_reactions;
create trigger message_reactions_bump after insert or delete on message_reactions
  for each row execute function bump_message();
drop trigger if exists messages_reply_bump on messages;
create trigger messages_reply_bump after insert or update of deleted_at on messages
  for each row when (new.parent_id is not null) execute function bump_message();

drop trigger if exists kudos_notify on kudos;
create trigger kudos_notify after insert or delete on kudos
  for each row execute function notify_kind('kudos');

-- Users: only changes people can see (not the periodic website re-check stamp).
drop trigger if exists users_notify on users;
drop trigger if exists users_notify_insdel on users;
create trigger users_notify_insdel after insert or delete on users
  for each row execute function notify_kind('users');
drop trigger if exists users_notify_upd on users;
create trigger users_notify_upd after update on users
  for each row when (
    (old.full_name, old.role, old.status, old.title, old.avatar_color)
    is distinct from (new.full_name, new.role, new.status, new.title, new.avatar_color)
  ) execute function notify_kind('users');

-- ---------- Seed channels --------------------------------------------
insert into channels (name, description) values
  ('general',       'Company-wide chat for everyone'),
  ('announcements', 'Important updates from mentors and admins'),
  ('daily-reports', 'Every submitted daily report is posted here automatically'),
  ('random',        'Off-topic, memes and fun')
on conflict (name) do nothing;

-- ---------- Anti-spam lookups (recent rows per person) --------------------------
create index if not exists messages_user_created_idx on messages (user_id, created_at desc);
create index if not exists tasks_creator_created_idx on tasks (created_by, created_at desc);
create index if not exists report_comments_user_created_idx on report_comments (user_id, created_at desc);

-- Actions that leave no row behind (like toggling a reaction on and off), counted for anti-spam.
create table if not exists rate_events (
  user_id uuid not null references users (id) on delete cascade,
  kind    text not null,
  at      timestamptz not null default now()
);
create index if not exists rate_events_lookup_idx on rate_events (user_id, kind, at desc);

-- ---------- Real hours ---------------------------------------------------------------
-- Hours above what focus sprints measured are "self-reported" and need a short reason.
alter table daily_reports add column if not exists extra_reason text not null default '';
do $$ begin
  alter table daily_reports add constraint daily_reports_extra_reason_len check (char_length(extra_reason) <= 300);
exception when duplicate_object then null; end $$;
-- A sprint can be for a task: time per task, and finishing the task stops its timer.
alter table sprints add column if not exists task_id uuid references tasks (id) on delete set null;
create index if not exists sprints_task_idx on sprints (task_id) where task_id is not null;

-- ---------- Breaks during a sprint ----------------------------------------------------
-- paused_at is set while on a break; break_seconds adds up finished breaks, so the sprint's
-- end moves by that much. "minutes" is saved at each break, so work before it counts at once.
alter table sprints add column if not exists paused_at timestamptz;
alter table sprints add column if not exists break_seconds int not null default 0;
-- When their hub was last open during the sprint, and whether it was closed too long to earn XP.
alter table sprints add column if not exists seen_at timestamptz not null default now();
alter table sprints add column if not exists app_closed boolean not null default false;
alter table sprints add column if not exists closed_seconds int not null default 0; -- all the times it was closed, added up
-- Sprints: only changes people can see. seen_at / closed_seconds are refreshed all the time by every
-- open hub; announcing those would make every hub re-fetch, over and over.
drop trigger if exists sprints_notify on sprints;
drop trigger if exists sprints_notify_insdel on sprints;
create trigger sprints_notify_insdel after insert or delete on sprints
  for each row execute function notify_kind('sprints');
drop trigger if exists sprints_notify_upd on sprints;
create trigger sprints_notify_upd after update on sprints
  for each row when (
    (old.label, old.planned_minutes, old.started_at, old.ended_at, old.minutes, old.task_id, old.paused_at, old.break_seconds, old.app_closed)
    is distinct from (new.label, new.planned_minutes, new.started_at, new.ended_at, new.minutes, new.task_id, new.paused_at, new.break_seconds, new.app_closed)
  ) execute function notify_kind('sprints');
-- Why and when: seen by the person themself, mentors and admins only.
create table if not exists sprint_breaks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references users (id) on delete cascade,
  sprint_id  uuid references sprints (id) on delete set null,
  reason     text not null check (char_length(reason) between 3 and 200),
  started_at timestamptz not null default now(),
  ended_at   timestamptz,
  came_back  boolean not null default false     -- false once ended = the sprint was ended instead
);
create index if not exists sprint_breaks_user_idx on sprint_breaks (user_id, started_at desc);
create index if not exists sprint_breaks_started_idx on sprint_breaks (started_at desc);
create unique index if not exists sprint_breaks_one_open on sprint_breaks (user_id) where ended_at is null;
