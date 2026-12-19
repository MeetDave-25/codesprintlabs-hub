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

-- ---------- Seed channels --------------------------------------------
insert into channels (name, description) values
  ('general',       'Company-wide chat for everyone'),
  ('announcements', 'Important updates from mentors and admins'),
  ('daily-reports', 'Every submitted daily report is posted here automatically'),
  ('random',        'Off-topic, memes and fun')
on conflict (name) do nothing;
