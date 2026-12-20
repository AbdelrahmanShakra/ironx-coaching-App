-- Opt-in public leaderboard. Only Mini nickname and aggregate points are exposed.
-- Internal aggregation runs in a non-exposed schema; public RPC wrapper is invoker-only.
-- Apply to a disposable development project first; do not push blindly to Production.
begin;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.ironx_get_points_leaderboard_internal()
returns table (
  rank bigint,
  nickname text,
  total_points bigint,
  avatar_stage smallint
)
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  with visible_scores as (
    select
      gp.user_id,
      coalesce(nullif(trim(gp.nickname), ''), 'Mini Member') as nickname,
      coalesce(sum(pl.points_delta), 0)::bigint as total_points,
      gp.avatar_stage
    from public.ironx_v2_gamification_profiles gp
    join public.ironx_v2_settings settings
      on settings.user_id = gp.user_id
     and settings.leaderboard_visibility = 'public'
    left join public.ironx_v2_points_ledger pl
      on pl.user_id = gp.user_id
    where (select auth.uid()) is not null
    group by gp.user_id, gp.nickname, gp.avatar_stage
  )
  select
    row_number() over (order by total_points desc, nickname asc) as rank,
    nickname,
    total_points,
    avatar_stage
  from visible_scores
  order by total_points desc, nickname asc
  limit 50;
$$;

revoke all on function private.ironx_get_points_leaderboard_internal() from public, anon;
grant execute on function private.ironx_get_points_leaderboard_internal() to authenticated;

create or replace function public.ironx_get_points_leaderboard()
returns table (rank bigint, nickname text, total_points bigint, avatar_stage smallint)
language sql
stable
security invoker
set search_path = pg_catalog, public, private
as $$
  select * from private.ironx_get_points_leaderboard_internal();
$$;

revoke all on function public.ironx_get_points_leaderboard() from public, anon;
grant execute on function public.ironx_get_points_leaderboard() to authenticated;

commit;
