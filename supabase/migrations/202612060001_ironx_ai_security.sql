-- AI abuse controls and strict assignment-aware access to canonical core plans.
begin;

create table if not exists public.ironx_ai_rate_limits (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0 check (request_count >= 0)
);
alter table public.ironx_ai_rate_limits enable row level security;
revoke all on public.ironx_ai_rate_limits from anon, authenticated;

create or replace function public.ironx_consume_ai_quota(
  input_limit integer default 20,
  input_window_seconds integer default 300
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_count integer;
  v_now timestamptz := now();
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if input_limit is null or input_limit < 1 or input_limit > 100
     or input_window_seconds is null or input_window_seconds < 30 or input_window_seconds > 3600 then
    raise exception 'Invalid rate limit configuration';
  end if;

  insert into public.ironx_ai_rate_limits(user_id, window_started_at, request_count)
  values (auth.uid(), v_now, 1)
  on conflict (user_id) do update set
    window_started_at = case
      when ironx_ai_rate_limits.window_started_at <= v_now - make_interval(secs => input_window_seconds)
      then v_now else ironx_ai_rate_limits.window_started_at end,
    request_count = case
      when ironx_ai_rate_limits.window_started_at <= v_now - make_interval(secs => input_window_seconds)
      then 1 else least(ironx_ai_rate_limits.request_count + 1, input_limit + 1) end
  returning request_count into v_count;

  return v_count <= input_limit;
end;
$$;
revoke all on function public.ironx_consume_ai_quota(integer, integer) from public, anon;
grant execute on function public.ironx_consume_ai_quota(integer, integer) to authenticated;

-- The original core policies allowed any coach to read every member's canonical plans.
-- Replace them with assignment-scoped policies; admins retain operational access.
drop policy if exists workout_member_read on public.workout_plans;
drop policy if exists workout_coach_write on public.workout_plans;
drop policy if exists ironx_workout_plans_read_scoped on public.workout_plans;
drop policy if exists ironx_workout_plans_staff_insert on public.workout_plans;
drop policy if exists ironx_workout_plans_staff_update on public.workout_plans;
drop policy if exists ironx_workout_plans_staff_delete on public.workout_plans;

create policy ironx_workout_plans_read_scoped on public.workout_plans
for select to authenticated using (
  member_id = auth.uid()
  or public.ironx_is_admin()
  or public.ironx_is_assigned_coach(member_id)
);
create policy ironx_workout_plans_staff_insert on public.workout_plans
for insert to authenticated with check (
  public.ironx_is_admin()
  or (coach_id = auth.uid() and public.ironx_is_assigned_coach(member_id))
);
create policy ironx_workout_plans_staff_update on public.workout_plans
for update to authenticated
using (public.ironx_is_admin() or (coach_id = auth.uid() and public.ironx_is_assigned_coach(member_id)))
with check (public.ironx_is_admin() or (coach_id = auth.uid() and public.ironx_is_assigned_coach(member_id)));
create policy ironx_workout_plans_staff_delete on public.workout_plans
for delete to authenticated using (
  public.ironx_is_admin()
  or (coach_id = auth.uid() and public.ironx_is_assigned_coach(member_id))
);

-- Apply the same assignment rule to canonical nutrition plans.
drop policy if exists nutrition_member_read on public.nutrition_plans;
drop policy if exists nutrition_coach_write on public.nutrition_plans;
drop policy if exists ironx_nutrition_plans_read_scoped on public.nutrition_plans;
drop policy if exists ironx_nutrition_plans_staff_insert on public.nutrition_plans;
drop policy if exists ironx_nutrition_plans_staff_update on public.nutrition_plans;
drop policy if exists ironx_nutrition_plans_staff_delete on public.nutrition_plans;

create policy ironx_nutrition_plans_read_scoped on public.nutrition_plans
for select to authenticated using (
  member_id = auth.uid()
  or public.ironx_is_admin()
  or public.ironx_is_assigned_coach(member_id)
);
create policy ironx_nutrition_plans_staff_insert on public.nutrition_plans
for insert to authenticated with check (
  public.ironx_is_admin()
  or (coach_id = auth.uid() and public.ironx_is_assigned_coach(member_id))
);
create policy ironx_nutrition_plans_staff_update on public.nutrition_plans
for update to authenticated
using (public.ironx_is_admin() or (coach_id = auth.uid() and public.ironx_is_assigned_coach(member_id)))
with check (public.ironx_is_admin() or (coach_id = auth.uid() and public.ironx_is_assigned_coach(member_id)));
create policy ironx_nutrition_plans_staff_delete on public.nutrition_plans
for delete to authenticated using (
  public.ironx_is_admin()
  or (coach_id = auth.uid() and public.ironx_is_assigned_coach(member_id))
);

commit;
