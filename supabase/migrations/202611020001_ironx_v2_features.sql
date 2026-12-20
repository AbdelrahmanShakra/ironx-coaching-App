-- IRONX V2 foundation
-- Additive migration: does not modify existing IRONX tables.

create table if not exists public.ironx_v2_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  leaderboard_visibility text not null default 'private'
    check (leaderboard_visibility in ('public', 'friends', 'private')),
  created_at timestamptz not null default now()
);

create table if not exists public.ironx_v2_workout_schedule (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  is_rest_day boolean not null default false,
  workout_name text,
  created_at timestamptz not null default now(),
  unique (user_id, day_of_week)
);

create table if not exists public.ironx_v2_workout_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  workout_date date not null,
  status text not null check (status in ('completed', 'missed', 'excused')),
  workout_name text,
  duration_minutes integer check (
    duration_minutes is null or duration_minutes between 1 and 600
  ),
  absence_reason text,
  notes text,
  created_at timestamptz not null default now(),
  unique (user_id, workout_date),
  check (
    status <> 'excused'
    or nullif(trim(absence_reason), '') is not null
  )
);

create table if not exists public.ironx_v2_points_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  points_delta integer not null,
  reason text not null check (
    reason in (
      'workout_completed',
      'missed_workout',
      'achievement',
      'streak_bonus',
      'admin_adjustment'
    )
  ),
  reference_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.ironx_v2_gamification_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  nickname text check (
    nickname is null or char_length(nickname) between 2 and 24
  ),
  avatar_stage smallint not null default 0
    check (avatar_stage between 0 and 10),
  created_at timestamptz not null default now()
);

create index if not exists ironx_v2_schedule_user_idx
  on public.ironx_v2_workout_schedule(user_id);

create index if not exists ironx_v2_logs_user_date_idx
  on public.ironx_v2_workout_logs(user_id, workout_date desc);

create index if not exists ironx_v2_points_user_date_idx
  on public.ironx_v2_points_ledger(user_id, created_at desc);

-- Enable Row Level Security on every V2 table.
alter table public.ironx_v2_settings enable row level security;
alter table public.ironx_v2_workout_schedule enable row level security;
alter table public.ironx_v2_workout_logs enable row level security;
alter table public.ironx_v2_points_ledger enable row level security;
alter table public.ironx_v2_gamification_profiles enable row level security;

-- Settings: each user can manage only their own settings.
drop policy if exists ironx_v2_settings_owner
  on public.ironx_v2_settings;

create policy ironx_v2_settings_owner
  on public.ironx_v2_settings
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Workout schedule: owner only.
drop policy if exists ironx_v2_schedule_owner
  on public.ironx_v2_workout_schedule;

create policy ironx_v2_schedule_owner
  on public.ironx_v2_workout_schedule
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Workout logs: owner only.
drop policy if exists ironx_v2_logs_owner
  on public.ironx_v2_workout_logs;

create policy ironx_v2_logs_owner
  on public.ironx_v2_workout_logs
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Points: users may read their own ledger.
-- No direct client insert/update/delete permissions.
drop policy if exists ironx_v2_points_read_own
  on public.ironx_v2_points_ledger;

create policy ironx_v2_points_read_own
  on public.ironx_v2_points_ledger
  for select to authenticated
  using (user_id = auth.uid());

-- Gamification profile: owner only for now.
drop policy if exists ironx_v2_game_profile_owner
  on public.ironx_v2_gamification_profiles;

create policy ironx_v2_game_profile_owner
  on public.ironx_v2_gamification_profiles
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.ironx_v2_settings from anon;
revoke all on public.ironx_v2_workout_schedule from anon;
revoke all on public.ironx_v2_workout_logs from anon;
revoke all on public.ironx_v2_points_ledger from anon;
revoke all on public.ironx_v2_gamification_profiles from anon;

grant select, insert, update, delete
  on public.ironx_v2_settings to authenticated;

grant select, insert, update, delete
  on public.ironx_v2_workout_schedule to authenticated;

grant select, insert, update, delete
  on public.ironx_v2_workout_logs to authenticated;

grant select
  on public.ironx_v2_points_ledger to authenticated;

grant select, insert, update, delete
  on public.ironx_v2_gamification_profiles to authenticated;
