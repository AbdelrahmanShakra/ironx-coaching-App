-- Move SECURITY DEFINER implementations out of the exposed public API schema.
-- Public RPC names remain available as SECURITY INVOKER wrappers for compatibility.
-- Run after validating the complete pending migration chain on a disposable database.
begin;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

do $preflight$
begin
  if to_regprocedure('public.ironx_is_admin()') is null
     or to_regprocedure('public.ironx_is_assigned_coach(uuid)') is null
     or to_regprocedure('public.ironx_user_role(uuid)') is null
     or to_regprocedure('public.ironx_consume_ai_quota(integer,integer)') is null
     or to_regprocedure('public.redeem_ironx_trial_code(text)') is null then
    raise exception 'Expected IRONX security helper functions are missing; migration stopped';
  end if;
end;
$preflight$;

alter function public.ironx_is_admin() set schema private;
alter function private.ironx_is_admin() rename to ironx_is_admin_internal;
alter function public.ironx_is_assigned_coach(uuid) set schema private;
alter function private.ironx_is_assigned_coach(uuid) rename to ironx_is_assigned_coach_internal;
alter function public.ironx_user_role(uuid) set schema private;
alter function private.ironx_user_role(uuid) rename to ironx_user_role_internal;
alter function public.ironx_consume_ai_quota(integer,integer) set schema private;
alter function private.ironx_consume_ai_quota(integer,integer) rename to ironx_consume_ai_quota_internal;
alter function public.redeem_ironx_trial_code(text) set schema private;
alter function private.redeem_ironx_trial_code(text) rename to redeem_ironx_trial_code_internal;

-- Restrict role lookup to the caller, their assigned coach/client, or an administrator.
create or replace function private.ironx_user_role_internal(target_user uuid)
returns text language sql stable security definer
set search_path = pg_catalog, public, auth, private
as $$
  select p.role
  from public.profiles p
  where p.id = target_user
    and (
      target_user = (select auth.uid())
      or private.ironx_is_admin_internal()
      or exists (
        select 1 from public.ironx_coach_clients cc
        where cc.is_active = true
          and ((cc.coach_id = (select auth.uid()) and cc.client_id = target_user)
            or (cc.client_id = (select auth.uid()) and cc.coach_id = target_user))
      )
    )
  limit 1;
$$;

-- The Edge Function always uses 20 requests / 300 seconds. Ignore caller-supplied
-- values so a direct RPC call cannot weaken its own quota configuration.
create or replace function private.ironx_consume_ai_quota_internal(
  input_limit integer default 20,
  input_window_seconds integer default 300
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_count integer;
  v_now timestamptz := pg_catalog.now();
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if input_limit is distinct from 20 or input_window_seconds is distinct from 300 then
    raise exception 'Invalid rate limit configuration' using errcode = '22023';
  end if;
  insert into public.ironx_ai_request_limits(user_id,window_started_at,request_count)
  values(v_user_id,v_now,1)
  on conflict(user_id) do update set
    window_started_at=case
      when public.ironx_ai_request_limits.window_started_at <= v_now - interval '300 seconds' then v_now
      else public.ironx_ai_request_limits.window_started_at end,
    request_count=case
      when public.ironx_ai_request_limits.window_started_at <= v_now - interval '300 seconds' then 1
      else least(public.ironx_ai_request_limits.request_count+1,21) end
  returning request_count into v_count;
  return v_count <= 20;
end;
$$;

-- Public names are invoker-only. The private implementation checks auth.uid() internally.
create or replace function public.ironx_is_admin()
returns boolean language sql stable security invoker
set search_path = pg_catalog, public, private
as $$ select private.ironx_is_admin_internal(); $$;

create or replace function public.ironx_is_assigned_coach(target_client uuid)
returns boolean language sql stable security invoker
set search_path = pg_catalog, public, private
as $$ select private.ironx_is_assigned_coach_internal(target_client); $$;

create or replace function public.ironx_user_role(target_user uuid)
returns text language sql stable security invoker
set search_path = pg_catalog, public, private
as $$ select private.ironx_user_role_internal(target_user); $$;

create or replace function public.ironx_consume_ai_quota(
  input_limit integer default 20,
  input_window_seconds integer default 300
)
returns boolean language sql security invoker
set search_path = pg_catalog, public, private
as $$ select private.ironx_consume_ai_quota_internal(20,300); $$;

create or replace function public.redeem_ironx_trial_code(p_code text)
returns jsonb language sql security invoker
set search_path = pg_catalog, public, private
as $$ select private.redeem_ironx_trial_code_internal(p_code); $$;

-- Private implementations remain callable by authenticated requests through the wrappers,
-- but are not exposed as PostgREST RPC endpoints because the schema is not exposed.
revoke all on function private.ironx_is_admin_internal() from public, anon;
revoke all on function private.ironx_is_assigned_coach_internal(uuid) from public, anon;
revoke all on function private.ironx_user_role_internal(uuid) from public, anon;
revoke all on function private.ironx_consume_ai_quota_internal(integer,integer) from public, anon;
revoke all on function private.redeem_ironx_trial_code_internal(text) from public, anon;
grant execute on function private.ironx_is_admin_internal() to authenticated;
grant execute on function private.ironx_is_assigned_coach_internal(uuid) to authenticated;
grant execute on function private.ironx_user_role_internal(uuid) to authenticated;
grant execute on function private.ironx_consume_ai_quota_internal(integer,integer) to authenticated;
grant execute on function private.redeem_ironx_trial_code_internal(text) to authenticated;

revoke all on function public.ironx_is_admin() from public, anon;
revoke all on function public.ironx_is_assigned_coach(uuid) from public, anon;
revoke all on function public.ironx_user_role(uuid) from public, anon;
revoke all on function public.ironx_consume_ai_quota(integer,integer) from public, anon;
revoke all on function public.redeem_ironx_trial_code(text) from public, anon;
grant execute on function public.ironx_is_admin() to authenticated;
grant execute on function public.ironx_is_assigned_coach(uuid) to authenticated;
grant execute on function public.ironx_user_role(uuid) to authenticated;
grant execute on function public.ironx_consume_ai_quota(integer,integer) to authenticated;
grant execute on function public.redeem_ironx_trial_code(text) to authenticated;

-- Legacy public role helpers are not referenced by current RLS policies or app code.
do $$
begin
  if to_regprocedure('public.ironx_is_coach()') is not null then
    execute 'revoke all on function public.ironx_is_coach() from public, anon, authenticated';
  end if;
  if to_regprocedure('public.ironx_is_coach(uuid)') is not null then
    execute 'revoke all on function public.ironx_is_coach(uuid) from public, anon, authenticated';
  end if;
  if to_regprocedure('public.ironx_role_for(uuid)') is not null then
    execute 'revoke all on function public.ironx_role_for(uuid) from public, anon, authenticated';
  end if;
  if to_regprocedure('public.is_coach()') is not null then
    execute 'revoke all on function public.is_coach() from public, anon, authenticated';
  end if;
end $$;

commit;
