begin;

create or replace function private.ironx_complete_workout(
  p_workout_date date,
  p_workout_name text,
  p_duration_minutes integer,
  p_notes text,
  p_sets jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $$
declare
  v_uid uuid := auth.uid();
  v_log public.ironx_v2_workout_logs%rowtype;
  v_reward jsonb;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_workout_date is null
     or p_workout_name is null
     or char_length(trim(p_workout_name)) not between 1 and 160 then
    raise exception 'Invalid workout details' using errcode = '22023';
  end if;

  if p_duration_minutes is not null
     and p_duration_minutes not between 1 and 600 then
    raise exception 'Invalid workout duration' using errcode = '22023';
  end if;

  if p_notes is not null and char_length(p_notes) > 10000 then
    raise exception 'Workout notes are too long' using errcode = '22023';
  end if;

  if jsonb_typeof(p_sets) is distinct from 'array' then
    raise exception 'Workout sets must be an array' using errcode = '22023';
  end if;

  v_count := jsonb_array_length(p_sets);
  if v_count < 1 or v_count > 500 then
    raise exception 'Workout must contain between 1 and 500 sets'
      using errcode = '22023';
  end if;

  insert into public.ironx_v2_workout_logs (
    user_id, workout_date, status, workout_name,
    duration_minutes, notes
  )
  values (
    v_uid, p_workout_date, 'completed', trim(p_workout_name),
    p_duration_minutes, p_notes
  )
  returning * into v_log;

  insert into public.ironx_v2_workout_sets (
    workout_log_id, user_id, exercise_name,
    exercise_order, set_number, weight_kg, reps
  )
  select
    v_log.id, v_uid, x."exerciseName",
    x."exerciseOrder", x."setNumber", x."weightKg", x.reps
  from jsonb_to_recordset(p_sets) as x(
    "exerciseName" text,
    "exerciseOrder" integer,
    "setNumber" integer,
    "weightKg" numeric,
    reps integer
  );

  v_reward := private.ironx_finalize_workout(v_log.id);

  return jsonb_build_object(
    'ok', true,
    'id', v_log.id,
    'workout_date', v_log.workout_date,
    'status', v_log.status,
    'workout_name', v_log.workout_name,
    'reward', v_reward
  );
end;
$$;

create or replace function public.ironx_complete_workout(
  p_workout_date date,
  p_workout_name text,
  p_duration_minutes integer,
  p_notes text,
  p_sets jsonb
)
returns jsonb
language sql
security invoker
set search_path = pg_catalog, public, private
as $$
  select private.ironx_complete_workout(
    p_workout_date, p_workout_name,
    p_duration_minutes, p_notes, p_sets
  );
$$;

revoke all on function private.ironx_finalize_workout(uuid)
  from public, anon, authenticated;
revoke all on function public.ironx_finalize_workout(uuid)
  from public, anon, authenticated;

revoke all on function private.ironx_complete_workout(date,text,integer,text,jsonb)
  from public, anon;
grant execute on function private.ironx_complete_workout(date,text,integer,text,jsonb)
  to authenticated;
revoke all on function public.ironx_complete_workout(date,text,integer,text,jsonb)
  from public, anon;
grant execute on function public.ironx_complete_workout(date,text,integer,text,jsonb)
  to authenticated;

drop policy if exists ironx_v2_logs_owner
  on public.ironx_v2_workout_logs;
create policy ironx_v2_logs_select_owner
  on public.ironx_v2_workout_logs
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists ironx_v2_workout_sets_owner
  on public.ironx_v2_workout_sets;
-- Also remove the legacy production policy name discovered during the live DB audit.
drop policy if exists ironx_workout_sets_owner_all
  on public.ironx_v2_workout_sets;
create policy ironx_v2_workout_sets_select_owner
  on public.ironx_v2_workout_sets
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all privileges
  on public.ironx_v2_workout_logs from authenticated;
grant select on public.ironx_v2_workout_logs to authenticated;

revoke all privileges
  on public.ironx_v2_workout_sets from authenticated;
grant select on public.ironx_v2_workout_sets to authenticated;

commit;
