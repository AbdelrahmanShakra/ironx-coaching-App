-- Persist individual workout sets captured by the mobile workout completion flow.
-- Safe additive migration: set rows are owner-scoped and cascade with their workout log.

begin;

create unique index if not exists ironx_v2_workout_logs_id_user_uidx
  on public.ironx_v2_workout_logs(id, user_id);

create table if not exists public.ironx_v2_workout_sets (
  id uuid primary key default gen_random_uuid(),
  workout_log_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  exercise_name text not null check (char_length(trim(exercise_name)) between 1 and 160),
  exercise_order integer not null check (exercise_order between 0 and 100),
  set_number integer not null check (set_number between 1 and 50),
  weight_kg numeric(7,2) check (weight_kg is null or weight_kg between 0 and 2000),
  reps integer not null check (reps between 1 and 1000),
  created_at timestamptz not null default now(),
  constraint ironx_v2_workout_sets_log_owner_fk
    foreign key (workout_log_id, user_id)
    references public.ironx_v2_workout_logs(id, user_id)
    on delete cascade,
  constraint ironx_v2_workout_sets_unique
    unique (workout_log_id, exercise_order, set_number)
);

create index if not exists ironx_v2_workout_sets_user_log_idx
  on public.ironx_v2_workout_sets(user_id, workout_log_id);

alter table public.ironx_v2_workout_sets enable row level security;

drop policy if exists ironx_v2_workout_sets_owner
  on public.ironx_v2_workout_sets;
create policy ironx_v2_workout_sets_owner
  on public.ironx_v2_workout_sets
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.ironx_v2_workout_sets from anon;
grant select, insert, delete on public.ironx_v2_workout_sets to authenticated;

commit;
