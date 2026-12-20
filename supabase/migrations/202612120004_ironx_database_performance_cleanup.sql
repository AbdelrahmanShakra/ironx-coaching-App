-- Safe database-linter cleanup: cache auth.uid() per statement, index foreign keys,
-- remove only confirmed byte-for-byte duplicate indexes, and merge overlapping policies.
begin;

-- Replace per-row auth.uid() evaluation with a scalar subquery so PostgreSQL can init-plan it.
do $policy_rewrite$
declare r record; v_sql text; v_qual text; v_check text;
begin
  for r in
    select schemaname,tablename,policyname,qual,with_check
    from pg_policies
    where schemaname='public'
      and ((qual is not null and qual like '%auth.uid()%')
        or (with_check is not null and with_check like '%auth.uid()%'))
  loop
    v_sql := format('alter policy %I on %I.%I',r.policyname,r.schemaname,r.tablename);
    if r.qual is not null then
      v_qual := regexp_replace(r.qual,'auth\.uid\(\)','(select auth.uid())','g');
      v_sql := v_sql || format(' using (%s)',v_qual);
    end if;
    if r.with_check is not null then
      v_check := regexp_replace(r.with_check,'auth\.uid\(\)','(select auth.uid())','g');
      v_sql := v_sql || format(' with check (%s)',v_check);
    end if;
    execute v_sql;
  end loop;
end;
$policy_rewrite$;

-- Merge duplicate profile policies without changing the self-service or admin authorization rules.
drop policy if exists ironx_profiles_admin_insert on public.profiles;
drop policy if exists ironx_profiles_insert_self on public.profiles;
create policy ironx_profiles_insert_self_or_admin on public.profiles
  for insert to authenticated
  with check (
    (id=(select auth.uid()) and role='client')
    or public.ironx_is_admin()
  );

drop policy if exists ironx_profiles_admin_update on public.profiles;
drop policy if exists ironx_profiles_update_self on public.profiles;
create policy ironx_profiles_update_self_or_admin on public.profiles
  for update to authenticated
  using (id=(select auth.uid()) or public.ironx_is_admin())
  with check (id=(select auth.uid()) or public.ironx_is_admin());

-- Separate admin write policies from the read policy to avoid duplicate SELECT policies.
drop policy if exists ironx_assignments_admin_manage on public.ironx_coach_clients;
create policy ironx_assignments_admin_insert on public.ironx_coach_clients
  for insert to authenticated with check (public.ironx_is_admin());
create policy ironx_assignments_admin_update on public.ironx_coach_clients
  for update to authenticated using (public.ironx_is_admin()) with check (public.ironx_is_admin());
create policy ironx_assignments_admin_delete on public.ironx_coach_clients
  for delete to authenticated using (public.ironx_is_admin());

-- Six valid foreign-key indexes; legacy checkins/plans tables are not part of this schema.
create index if not exists progress_checkins_created_by_idx on public.progress_checkins(created_by);
create index if not exists ironx_coach_clients_assigned_by_idx on public.ironx_coach_clients(assigned_by);
create index if not exists ironx_payment_records_verified_by_idx on public.ironx_payment_records(verified_by);
create index if not exists ironx_v2_workout_sets_exercise_library_id_idx on public.ironx_v2_workout_sets(exercise_library_id);
create index if not exists nutrition_plans_coach_id_idx on public.nutrition_plans(coach_id);

create index if not exists trial_access_codes_redeemed_by_idx on public.trial_access_codes(redeemed_by);

-- Remove only duplicates whose indexed columns/order were confirmed identical by pg_indexes.
drop index if exists public.ai_messages_user_idx;
drop index if exists public.messages_receiver_idx;
drop index if exists public.coach_messages_sender_receiver_created_idx;
drop index if exists public.coach_messages_users_idx;
drop index if exists public.messages_pair_idx;

commit;
