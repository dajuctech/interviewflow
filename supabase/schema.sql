-- InterviewFlow — Supabase/Postgres schema
-- Run this in the Supabase SQL editor (or `supabase db push`).
-- Row-Level Security is enabled so each user only sees their own data.

-- ----------------------------------------------------------------------------
-- profiles: one row per auth user, created automatically on signup
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text,
  plan        text not null default 'free' check (plan in ('free', 'pro')),
  created_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles are viewable by owner" on public.profiles;
create policy "profiles are viewable by owner"
  on public.profiles for select using (auth.uid() = id);

drop policy if exists "profiles are updatable by owner" on public.profiles;
create policy "profiles are updatable by owner"
  on public.profiles for update using (auth.uid() = id);

-- Create a profile row automatically when a new auth user is created.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- jobs: a job description the user wants to practise for
-- ----------------------------------------------------------------------------
create table if not exists public.jobs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  title       text not null,
  company     text,
  description text not null,
  created_at  timestamptz not null default now()
);

create index if not exists jobs_user_id_idx on public.jobs (user_id);
alter table public.jobs enable row level security;

drop policy if exists "jobs owner access" on public.jobs;
create policy "jobs owner access"
  on public.jobs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- sessions: one interview run against a job
-- ----------------------------------------------------------------------------
create table if not exists public.sessions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  job_id        uuid not null references public.jobs (id) on delete cascade,
  status        text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  report        jsonb,
  created_at    timestamptz not null default now(),
  completed_at  timestamptz
);

create index if not exists sessions_user_id_idx on public.sessions (user_id);
alter table public.sessions enable row level security;

drop policy if exists "sessions owner access" on public.sessions;
create policy "sessions owner access"
  on public.sessions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- questions: the generated questions for a session
-- ----------------------------------------------------------------------------
create table if not exists public.questions (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references public.sessions (id) on delete cascade,
  idx         int not null,
  text        text not null,
  focus       text not null,
  created_at  timestamptz not null default now(),
  unique (session_id, idx)
);

create index if not exists questions_session_id_idx on public.questions (session_id);
alter table public.questions enable row level security;

drop policy if exists "questions owner access" on public.questions;
create policy "questions owner access"
  on public.questions for all
  using (exists (select 1 from public.sessions s where s.id = session_id and s.user_id = auth.uid()))
  with check (exists (select 1 from public.sessions s where s.id = session_id and s.user_id = auth.uid()));

-- ----------------------------------------------------------------------------
-- scores: one row per answered question (the answer + its rubric scores)
-- ----------------------------------------------------------------------------
create table if not exists public.scores (
  id                     uuid primary key default gen_random_uuid(),
  session_id             uuid not null references public.sessions (id) on delete cascade,
  question_id            uuid not null references public.questions (id) on delete cascade,
  answer_text            text not null,
  technical_relevance    int not null,
  communication_clarity  int not null,
  problem_solving_depth  int not null,
  role_fit               int not null,
  feedback               text not null,
  follow_up              text not null,
  created_at             timestamptz not null default now(),
  unique (question_id)
);

create index if not exists scores_session_id_idx on public.scores (session_id);
alter table public.scores enable row level security;

drop policy if exists "scores owner access" on public.scores;
create policy "scores owner access"
  on public.scores for all
  using (exists (select 1 from public.sessions s where s.id = session_id and s.user_id = auth.uid()))
  with check (exists (select 1 from public.sessions s where s.id = session_id and s.user_id = auth.uid()));
