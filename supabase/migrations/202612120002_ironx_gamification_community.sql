-- IRONX community + gamification backend.
-- Additive only. Validate on a disposable development project before production rollout.
begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.ironx_paid_memberships') is null
     or to_regclass('public.ironx_payment_records') is null
     or to_regclass('public.ironx_v2_workout_logs') is null
     or to_regclass('public.ironx_v2_workout_sets') is null
     or to_regclass('public.ironx_v2_workout_schedule') is null
     or to_regclass('public.ironx_v2_points_ledger') is null then
    raise exception 'Apply the core and paid-membership migrations before IRONX community features';
  end if;
end;
$preflight$;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Idempotency ledger for server-issued rewards.
create table if not exists public.ironx_v2_reward_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_key text not null check (char_length(event_key) between 1 and 120),
  points_delta integer not null check (points_delta between -100 and 100),
  reason text not null check (reason in ('workout_completed','missed_workout','achievement','streak_bonus')),
  reference_id uuid,
  created_at timestamptz not null default now(),
  unique (user_id, event_key)
);
alter table public.ironx_v2_reward_events enable row level security;
revoke all on public.ironx_v2_reward_events from public, anon, authenticated;
create policy ironx_v2_reward_events_read_own on public.ironx_v2_reward_events
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.ironx_v2_reward_events to authenticated;

create table if not exists public.ironx_v2_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  achievement_code text not null check (achievement_code in ('gym_rat')),
  unlocked_at timestamptz not null default now(),
  unique (user_id, achievement_code)
);
alter table public.ironx_v2_achievements enable row level security;
revoke all on public.ironx_v2_achievements from public, anon, authenticated;
create policy ironx_v2_achievements_read_own on public.ironx_v2_achievements
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.ironx_v2_achievements to authenticated;

create table if not exists public.ironx_v2_reward_cycles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  cycle_key date not null,
  reward_code text not null check (reward_code in ('weekly_streak')),
  created_at timestamptz not null default now(),
  unique (user_id, cycle_key, reward_code)
);
alter table public.ironx_v2_reward_cycles enable row level security;
revoke all on public.ironx_v2_reward_cycles from public, anon, authenticated;
create policy ironx_v2_reward_cycles_read_own on public.ironx_v2_reward_cycles
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.ironx_v2_reward_cycles to authenticated;

-- Persisted head-to-head challenges. Scores are fictional Mini stages, not strength or body metrics.
create table if not exists public.ironx_v2_gym_battles (
  id uuid primary key default gen_random_uuid(),
  challenger_id uuid not null references public.profiles(id) on delete cascade,
  opponent_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','completed')),
  challenger_stage smallint check (challenger_stage between 0 and 10),
  opponent_stage smallint check (opponent_stage between 0 and 10),
  winner_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  completed_at timestamptz,
  check (challenger_id <> opponent_id),
  check (winner_id is null or winner_id in (challenger_id, opponent_id))
);
create index if not exists ironx_v2_gym_battles_participants_idx
  on public.ironx_v2_gym_battles(challenger_id, opponent_id, created_at desc);
alter table public.ironx_v2_gym_battles enable row level security;
revoke all on public.ironx_v2_gym_battles from public, anon, authenticated;
create policy ironx_v2_gym_battles_read_participants on public.ironx_v2_gym_battles
  for select to authenticated
  using (challenger_id = (select auth.uid()) or opponent_id = (select auth.uid()));
grant select on public.ironx_v2_gym_battles to authenticated;

-- Guardian connections require the member to invite the guardian and the guardian to accept.
-- No progress photos, food logs, messages, or private measurements are exposed by this feature.
create table if not exists public.ironx_v2_guardian_links (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id) on delete cascade,
  guardian_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','active','declined','revoked')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (member_id <> guardian_id),
  unique (member_id, guardian_id)
);
alter table public.ironx_v2_guardian_links enable row level security;
revoke all on public.ironx_v2_guardian_links from public, anon, authenticated;
create policy ironx_v2_guardian_links_read_participants on public.ironx_v2_guardian_links
  for select to authenticated
  using (member_id = (select auth.uid()) or guardian_id = (select auth.uid()));
grant select on public.ironx_v2_guardian_links to authenticated;

create table if not exists public.ironx_v2_guardian_invites (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id) on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null default (now()+interval '7 days'),
  redeemed_by uuid references public.profiles(id) on delete set null,
  redeemed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((redeemed_by is null and redeemed_at is null) or (redeemed_by is not null and redeemed_at is not null))
);
alter table public.ironx_v2_guardian_invites enable row level security;
revoke all on public.ironx_v2_guardian_invites from public,anon,authenticated;
create policy ironx_v2_guardian_invites_read_owner on public.ironx_v2_guardian_invites
  for select to authenticated using (member_id=(select auth.uid()));
grant select on public.ironx_v2_guardian_invites to authenticated;

-- Referrals are unique, account-bound, and reviewed by an assigned coach/admin before vouchers exist.
create table if not exists public.ironx_v2_referrals (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  invited_id uuid references public.profiles(id) on delete set null,
  referral_code_hash text not null unique,
  expires_at timestamptz not null default (now() + interval '30 days'),
  status text not null default 'issued' check (status in ('issued','pending_review','approved','rejected')),
  created_at timestamptz not null default now(),
  redeemed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  check (invited_id is null or invited_id <> inviter_id)
);
create index if not exists ironx_v2_referrals_inviter_idx on public.ironx_v2_referrals(inviter_id, created_at desc);
create unique index if not exists ironx_v2_referrals_one_per_invited_uidx on public.ironx_v2_referrals(invited_id) where invited_id is not null;
alter table public.ironx_v2_referrals enable row level security;
revoke all on public.ironx_v2_referrals from public, anon, authenticated;
create policy ironx_v2_referrals_read_participants on public.ironx_v2_referrals
  for select to authenticated using (inviter_id = (select auth.uid()) or invited_id = (select auth.uid()));
grant select on public.ironx_v2_referrals to authenticated;

create table if not exists public.ironx_v2_vouchers (
  id uuid primary key default gen_random_uuid(),
  referral_id uuid not null references public.ironx_v2_referrals(id) on delete cascade,
  beneficiary_id uuid not null references public.profiles(id) on delete cascade,
  code_hash text not null unique,
  discount_percent smallint not null check (discount_percent between 1 and 100),
  expires_at timestamptz not null,
  redeemed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (referral_id, beneficiary_id)
);
alter table public.ironx_v2_vouchers enable row level security;
revoke all on public.ironx_v2_vouchers from public, anon, authenticated;
create policy ironx_v2_vouchers_read_owner on public.ironx_v2_vouchers
  for select to authenticated using (beneficiary_id = (select auth.uid()));
grant select on public.ironx_v2_vouchers to authenticated;

-- Coach status and greeting are synced, but only assigned clients can read them.
create table if not exists public.ironx_v2_coach_status (
  coach_id uuid primary key references public.profiles(id) on delete cascade,
  mood text not null default 'Focused' check (mood in ('Focused','Motivated','Calm','Busy','Resting')),
  greeting text not null default '' check (char_length(greeting) <= 100),
  updated_at timestamptz not null default now()
);
alter table public.ironx_v2_coach_status enable row level security;
revoke all on public.ironx_v2_coach_status from public, anon, authenticated;
create policy ironx_v2_coach_status_read_assigned on public.ironx_v2_coach_status
  for select to authenticated using (coach_id = (select auth.uid()) or exists (
    select 1 from public.ironx_coach_clients cc
    where cc.coach_id = ironx_v2_coach_status.coach_id
      and cc.client_id = (select auth.uid()) and cc.is_active = true
  ));
create policy ironx_v2_coach_status_update_self on public.ironx_v2_coach_status
  for all to authenticated using (coach_id = (select auth.uid()) and public.ironx_user_role((select auth.uid())) in ('coach','admin'))
  with check (coach_id = (select auth.uid()) and public.ironx_user_role((select auth.uid())) in ('coach','admin'));
grant select, insert, update on public.ironx_v2_coach_status to authenticated;

-- Internal point awards are idempotent and never writable by the mobile client.
create or replace function private.ironx_award_event(
  p_user_id uuid, p_event_key text, p_points integer, p_reason text, p_reference_id uuid
) returns boolean
language plpgsql security definer set search_path = pg_catalog, public
as $$
declare v_inserted uuid;
begin
  if p_user_id is null
     or p_event_key is null
     or length(btrim(p_event_key)) not between 1 and 120
     or p_points is null
     or p_points not between -100 and 100
     or p_reason is null
     or p_reason not in ('workout_completed','missed_workout','achievement','streak_bonus') then
    raise exception 'Invalid reward event' using errcode = '22023';
  end if;
  insert into public.ironx_v2_reward_events(user_id,event_key,points_delta,reason,reference_id)
  values (p_user_id,btrim(p_event_key),p_points,p_reason,p_reference_id)
  on conflict (user_id,event_key) do nothing returning id into v_inserted;
  if v_inserted is null then return false; end if;
  insert into public.ironx_v2_points_ledger(user_id,points_delta,reason,reference_id)
  values (p_user_id,p_points,p_reason,p_reference_id);
  return true;
end;
$$;
revoke all on function private.ironx_award_event(uuid,text,integer,text,uuid) from public, anon, authenticated;

create or replace function private.ironx_finalize_workout(p_log_id uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, auth
as $$
declare
  v_uid uuid := (select auth.uid());
  v_log public.ironx_v2_workout_logs%rowtype;
  v_set_count integer;
  v_awarded boolean;
  v_week_start date := date_trunc('week', current_date)::date;
  v_scheduled integer;
  v_completed integer;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select * into v_log from public.ironx_v2_workout_logs
    where id = p_log_id and user_id = v_uid for update;
  if not found or v_log.status <> 'completed' then raise exception 'Completed workout not found' using errcode = '22023'; end if;
  select count(*)::integer into v_set_count from public.ironx_v2_workout_sets
    where workout_log_id = p_log_id and user_id = v_uid;
  if v_set_count < 1 then raise exception 'At least one completed set is required' using errcode = '22023'; end if;

  v_awarded := private.ironx_award_event(v_uid,'workout:'||p_log_id::text,least(25,5+v_set_count),'workout_completed',p_log_id);

  select count(*)::integer into v_scheduled
  from generate_series(v_week_start, current_date, interval '1 day') d(day_date)
  join public.ironx_v2_workout_schedule s on s.user_id=v_uid
    and s.day_of_week=extract(dow from d.day_date)::smallint and not s.is_rest_day;
  select count(*)::integer into v_completed
  from generate_series(v_week_start, current_date, interval '1 day') d(day_date)
  join public.ironx_v2_workout_schedule s on s.user_id=v_uid
    and s.day_of_week=extract(dow from d.day_date)::smallint and not s.is_rest_day
  join public.ironx_v2_workout_logs l on l.user_id=v_uid and l.workout_date=d.day_date and l.status='completed';
  if v_scheduled >= 3 and v_completed = v_scheduled then
    insert into public.ironx_v2_reward_cycles(user_id,cycle_key,reward_code)
    values(v_uid,v_week_start,'weekly_streak') on conflict do nothing;
    if found then
      perform private.ironx_award_event(v_uid,'streak:'||v_week_start::text,10,'streak_bonus',p_log_id);
    end if;
  end if;

  if (select count(distinct l.id) from public.ironx_v2_workout_logs l
      join public.ironx_v2_workout_sets ws on ws.workout_log_id=l.id and ws.user_id=l.user_id
      where l.user_id=v_uid and l.status='completed') >= 20 then
    insert into public.ironx_v2_achievements(user_id,achievement_code)
    values(v_uid,'gym_rat') on conflict do nothing;
    if found then
      perform private.ironx_award_event(v_uid,'achievement:gym_rat',20,'achievement',null);
    end if;
  end if;
  return jsonb_build_object('ok',true,'points_awarded',v_awarded,'set_count',v_set_count,'weekly_streak_bonus',v_scheduled>=3 and v_completed=v_scheduled);
end;
$$;

create or replace function public.ironx_finalize_workout(p_log_id uuid)
returns jsonb language sql security invoker set search_path = pg_catalog, public, private
as $$ select private.ironx_finalize_workout(p_log_id); $$;
revoke all on function private.ironx_finalize_workout(uuid) from public, anon;
grant execute on function private.ironx_finalize_workout(uuid) to authenticated;
revoke all on function public.ironx_finalize_workout(uuid) from public, anon;
grant execute on function public.ironx_finalize_workout(uuid) to authenticated;

create or replace function private.ironx_record_missed_workout(p_workout_date date,p_reason text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, auth
as $$
declare v_uid uuid := (select auth.uid()); v_log_id uuid;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_workout_date is null or p_workout_date >= current_date or p_workout_date < current_date-7 then
    raise exception 'Only a recent past workout date can be recorded' using errcode='22023';
  end if;
  if p_reason is null or length(trim(p_reason)) not between 3 and 240 then
    raise exception 'Please provide an absence reason (3–240 characters)' using errcode='22023';
  end if;
  if not exists(select 1 from public.ironx_v2_workout_schedule s where s.user_id=v_uid
      and s.day_of_week=extract(dow from p_workout_date)::smallint and not s.is_rest_day) then
    raise exception 'This date is not a scheduled training day' using errcode='22023';
  end if;
  insert into public.ironx_v2_workout_logs(user_id,workout_date,status,absence_reason)
  values(v_uid,p_workout_date,'missed',trim(p_reason)) returning id into v_log_id;
  perform private.ironx_award_event(v_uid,'missed:'||p_workout_date::text,-5,'missed_workout',v_log_id);
  return jsonb_build_object('ok',true,'points_delta',-5,'log_id',v_log_id);
exception when unique_violation then
  raise exception 'A workout record already exists for this date' using errcode='23505';
end;
$$;
create or replace function public.ironx_record_missed_workout(p_workout_date date,p_reason text)
returns jsonb language sql security invoker set search_path = pg_catalog, public, private
as $$ select private.ironx_record_missed_workout(p_workout_date,p_reason); $$;
revoke all on function private.ironx_record_missed_workout(date,text) from public, anon;
grant execute on function private.ironx_record_missed_workout(date,text) to authenticated;
revoke all on function public.ironx_record_missed_workout(date,text) from public, anon;
grant execute on function public.ironx_record_missed_workout(date,text) to authenticated;

create or replace function private.ironx_create_gym_battle(p_opponent_id uuid)
returns uuid language plpgsql security definer set search_path = pg_catalog, public, auth
as $$
declare v_uid uuid := (select auth.uid()); v_id uuid;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_opponent_id is null or p_opponent_id=v_uid then raise exception 'Choose another member' using errcode='22023'; end if;
  if not exists(select 1 from public.profiles p where p.id=p_opponent_id) then raise exception 'Member not found' using errcode='22023'; end if;
  if not exists(select 1 from public.ironx_v2_settings s where s.user_id=p_opponent_id and s.leaderboard_visibility='public') then
    raise exception 'The other member has not enabled public game challenges' using errcode='42501';
  end if;
  insert into public.ironx_v2_gym_battles(challenger_id,opponent_id) values(v_uid,p_opponent_id) returning id into v_id;
  return v_id;
end;
$$;
create or replace function private.ironx_respond_gym_battle(p_battle_id uuid,p_accept boolean)
returns boolean language plpgsql security definer set search_path = pg_catalog, public, auth
as $$
begin
  if (select auth.uid()) is null then raise exception 'Authentication required' using errcode='42501'; end if;
  update public.ironx_v2_gym_battles set status=case when p_accept then 'accepted' else 'declined' end, responded_at=now()
  where id=p_battle_id and opponent_id=(select auth.uid()) and status='pending';
  if not found then raise exception 'Challenge not found or already answered' using errcode='22023'; end if;
  return true;
end;
$$;
create or replace function private.ironx_complete_gym_battle(p_battle_id uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, auth
as $$
declare v_b public.ironx_v2_gym_battles%rowtype; v_a integer; v_o integer;
begin
  if (select auth.uid()) is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select * into v_b from public.ironx_v2_gym_battles where id=p_battle_id
    and (challenger_id=(select auth.uid()) or opponent_id=(select auth.uid())) for update;
  if not found or v_b.status<>'accepted' then raise exception 'Accepted challenge not found' using errcode='22023'; end if;
  select least(10,floor(count(*)/8.0))::integer into v_a from public.ironx_v2_workout_sets where user_id=v_b.challenger_id;
  select least(10,floor(count(*)/8.0))::integer into v_o from public.ironx_v2_workout_sets where user_id=v_b.opponent_id;
  update public.ironx_v2_gym_battles set status='completed',challenger_stage=v_a,opponent_stage=v_o,
    winner_id=case when v_a>v_o then v_b.challenger_id when v_o>v_a then v_b.opponent_id else null end,
    completed_at=now() where id=p_battle_id;
  return jsonb_build_object('ok',true,'challenger_stage',v_a,'opponent_stage',v_o,
    'winner_id',case when v_a>v_o then v_b.challenger_id when v_o>v_a then v_b.opponent_id else null end);
end;
$$;

create or replace function public.ironx_create_gym_battle(p_opponent_id uuid)
returns uuid language sql security invoker set search_path=pg_catalog,public,private
as $$ select private.ironx_create_gym_battle(p_opponent_id); $$;
create or replace function public.ironx_respond_gym_battle(p_battle_id uuid,p_accept boolean)
returns boolean language sql security invoker set search_path=pg_catalog,public,private
as $$ select private.ironx_respond_gym_battle(p_battle_id,p_accept); $$;
create or replace function public.ironx_complete_gym_battle(p_battle_id uuid)
returns jsonb language sql security invoker set search_path=pg_catalog,public,private
as $$ select private.ironx_complete_gym_battle(p_battle_id); $$;
revoke all on function private.ironx_create_gym_battle(uuid) from public,anon;
revoke all on function private.ironx_respond_gym_battle(uuid,boolean) from public,anon;
revoke all on function private.ironx_complete_gym_battle(uuid) from public,anon;
grant execute on function private.ironx_create_gym_battle(uuid) to authenticated;
grant execute on function private.ironx_respond_gym_battle(uuid,boolean) to authenticated;
grant execute on function private.ironx_complete_gym_battle(uuid) to authenticated;
revoke all on function public.ironx_create_gym_battle(uuid) from public,anon;
revoke all on function public.ironx_respond_gym_battle(uuid,boolean) from public,anon;
revoke all on function public.ironx_complete_gym_battle(uuid) from public,anon;
grant execute on function public.ironx_create_gym_battle(uuid) to authenticated;
grant execute on function public.ironx_respond_gym_battle(uuid,boolean) to authenticated;
grant execute on function public.ironx_complete_gym_battle(uuid) to authenticated;

create or replace function private.ironx_invite_guardian(p_guardian_id uuid)
returns uuid language plpgsql security definer set search_path=pg_catalog,public,auth
as $$
declare v_uid uuid := (select auth.uid()); v_id uuid;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_guardian_id is null or p_guardian_id=v_uid or not exists(select 1 from public.profiles p where p.id=p_guardian_id) then
    raise exception 'Valid guardian account required' using errcode='22023';
  end if;
  insert into public.ironx_v2_guardian_links(member_id,guardian_id,status) values(v_uid,p_guardian_id,'pending')
  on conflict(member_id,guardian_id) do update set status='pending',responded_at=null
  returning id into v_id;
  return v_id;
end;
$$;
create or replace function private.ironx_respond_guardian_link(p_link_id uuid,p_accept boolean)
returns boolean language plpgsql security definer set search_path=pg_catalog,public,auth
as $$
begin
  if (select auth.uid()) is null then raise exception 'Authentication required' using errcode='42501'; end if;
  update public.ironx_v2_guardian_links set status=case when p_accept then 'active' else 'declined' end,responded_at=now()
  where id=p_link_id and guardian_id=(select auth.uid()) and status='pending';
  if not found then raise exception 'Guardian request not found or already answered' using errcode='22023'; end if;
  return true;
end;
$$;
create or replace function private.ironx_revoke_guardian_link(p_link_id uuid)
returns boolean language plpgsql security definer set search_path=pg_catalog,public,auth
as $$
begin
  if (select auth.uid()) is null then raise exception 'Authentication required' using errcode='42501'; end if;
  update public.ironx_v2_guardian_links set status='revoked',responded_at=now()
  where id=p_link_id and member_id=(select auth.uid()) and status='active';
  if not found then raise exception 'Active guardian link not found' using errcode='22023'; end if;
  return true;
end;
$$;
create or replace function private.ironx_guardian_summary()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,auth
as $$
declare v_uid uuid := (select auth.uid()); v_result jsonb;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'member_name',p.display_name,
    'completed_sessions_30d',(select count(*) from public.ironx_v2_workout_logs l where l.user_id=gl.member_id and l.status='completed' and l.workout_date>=current_date-30),
    'active_membership',((select exists(select 1 from public.trial_redemptions m where m.user_id=gl.member_id and m.status='active' and m.expires_at>now())) or (select exists(select 1 from public.ironx_paid_memberships pm where pm.user_id=gl.member_id and pm.status='active' and pm.ends_at>now())))
  )), '[]'::jsonb) into v_result
  from public.ironx_v2_guardian_links gl join public.profiles p on p.id=gl.member_id
  where gl.guardian_id=v_uid and gl.status='active';
  return v_result;
end;
$$;
create or replace function public.ironx_invite_guardian(p_guardian_id uuid)
returns uuid language sql security invoker set search_path=pg_catalog,public,private
as $$ select private.ironx_invite_guardian(p_guardian_id); $$;
create or replace function public.ironx_respond_guardian_link(p_link_id uuid,p_accept boolean)
returns boolean language sql security invoker set search_path=pg_catalog,public,private
as $$ select private.ironx_respond_guardian_link(p_link_id,p_accept); $$;
create or replace function public.ironx_revoke_guardian_link(p_link_id uuid)
returns boolean language sql security invoker set search_path=pg_catalog,public,private
as $$ select private.ironx_revoke_guardian_link(p_link_id); $$;
create or replace function public.ironx_guardian_summary()
returns jsonb language sql stable security invoker set search_path=pg_catalog,public,private
as $$ select private.ironx_guardian_summary(); $$;
revoke all on function private.ironx_invite_guardian(uuid) from public,anon;
revoke all on function private.ironx_respond_guardian_link(uuid,boolean) from public,anon;
revoke all on function private.ironx_revoke_guardian_link(uuid) from public,anon;
revoke all on function private.ironx_guardian_summary() from public,anon;
grant execute on function private.ironx_invite_guardian(uuid) to authenticated;
grant execute on function private.ironx_respond_guardian_link(uuid,boolean) to authenticated;
grant execute on function private.ironx_revoke_guardian_link(uuid) to authenticated;
grant execute on function private.ironx_guardian_summary() to authenticated;
revoke all on function public.ironx_invite_guardian(uuid) from public,anon;
revoke all on function public.ironx_respond_guardian_link(uuid,boolean) from public,anon;
revoke all on function public.ironx_revoke_guardian_link(uuid) from public,anon;
revoke all on function public.ironx_guardian_summary() from public,anon;
grant execute on function public.ironx_invite_guardian(uuid) to authenticated;
grant execute on function public.ironx_respond_guardian_link(uuid,boolean) to authenticated;
grant execute on function public.ironx_revoke_guardian_link(uuid) to authenticated;
grant execute on function public.ironx_guardian_summary() to authenticated;

-- Member creates an invite code; guardian must redeem it from their own signed-in account.
create or replace function private.ironx_create_guardian_invite()
returns text language plpgsql security definer set search_path=pg_catalog,public,auth,extensions
as $$
declare v_uid uuid := (select auth.uid()); v_code text;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if (select count(*) from public.ironx_v2_guardian_invites where member_id=v_uid and created_at>=current_date)>=3 then
    raise exception 'Daily guardian invite limit reached' using errcode='22023';
  end if;
  v_code := 'IRG-'||upper(encode(extensions.gen_random_bytes(8),'hex'));
  insert into public.ironx_v2_guardian_invites(member_id,code_hash)
  values(v_uid,encode(extensions.digest(v_code,'sha256'),'hex'));
  return v_code;
end;
$$;
create or replace function private.ironx_accept_guardian_invite(p_code text)
returns uuid language plpgsql security definer set search_path=pg_catalog,public,auth,extensions
as $$
declare v_uid uuid := (select auth.uid()); v_invite public.ironx_v2_guardian_invites%rowtype; v_link uuid;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_code is null or p_code !~ '^IRG-[0-9A-F]{16}$' then raise exception 'Invalid guardian invite code' using errcode='22023'; end if;
  select * into v_invite from public.ironx_v2_guardian_invites
    where code_hash=encode(extensions.digest(upper(trim(p_code)),'sha256'),'hex')
      and redeemed_at is null and expires_at>now() for update;
  if not found or v_invite.member_id=v_uid then raise exception 'Invite invalid, expired, or already used' using errcode='22023'; end if;
  update public.ironx_v2_guardian_invites set redeemed_by=v_uid,redeemed_at=now() where id=v_invite.id;
  insert into public.ironx_v2_guardian_links(member_id,guardian_id,status,responded_at)
    values(v_invite.member_id,v_uid,'active',now())
    on conflict(member_id,guardian_id) do update set status='active',responded_at=now()
    returning id into v_link;
  return v_link;
end;
$$;
create or replace function public.ironx_create_guardian_invite()
returns text language sql security invoker set search_path=pg_catalog,public,private
as $$ select private.ironx_create_guardian_invite(); $$;
create or replace function public.ironx_accept_guardian_invite(p_code text)
returns uuid language sql security invoker set search_path=pg_catalog,public,private
as $$ select private.ironx_accept_guardian_invite(p_code); $$;
revoke all on function private.ironx_create_guardian_invite() from public,anon;
revoke all on function private.ironx_accept_guardian_invite(text) from public,anon;
grant execute on function private.ironx_create_guardian_invite() to authenticated;
grant execute on function private.ironx_accept_guardian_invite(text) to authenticated;
revoke all on function public.ironx_create_guardian_invite() from public,anon;
revoke all on function public.ironx_accept_guardian_invite(text) from public,anon;
grant execute on function public.ironx_create_guardian_invite() to authenticated;
grant execute on function public.ironx_accept_guardian_invite(text) to authenticated;

-- Referral codes are returned once in plaintext; only hashes are persisted.
create or replace function private.ironx_create_referral_code()
returns text language plpgsql security definer set search_path=pg_catalog,public,auth,extensions
as $$
declare v_uid uuid := (select auth.uid()); v_code text;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if (select count(*) from public.ironx_v2_referrals where inviter_id=v_uid and created_at>=current_date) >= 3 then
    raise exception 'Daily referral code limit reached' using errcode='22023';
  end if;
  v_code := 'IRX-'||upper(encode(extensions.gen_random_bytes(8),'hex'));
  insert into public.ironx_v2_referrals(inviter_id,referral_code_hash)
  values(v_uid,encode(extensions.digest(v_code,'sha256'),'hex'));
  return v_code;
end;
$$;
create or replace function private.ironx_redeem_referral(p_code text)
returns uuid language plpgsql security definer set search_path=pg_catalog,public,auth,extensions
as $$
declare v_uid uuid := (select auth.uid()); v_id uuid;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_code is null or p_code !~ '^IRX-[0-9A-F]{16}$' then raise exception 'Invalid referral code' using errcode='22023'; end if;
  update public.ironx_v2_referrals set invited_id=v_uid,status='pending_review',redeemed_at=now()
  where referral_code_hash=encode(extensions.digest(upper(trim(p_code)),'sha256'),'hex')
    and invited_id is null and inviter_id<>v_uid and status='issued' and expires_at>now()
  returning id into v_id;
  if v_id is null then raise exception 'Referral code invalid, expired, or already used' using errcode='22023'; end if;
  return v_id;
end;
$$;
create or replace function private.ironx_review_referral(p_referral_id uuid,p_discount_percent smallint)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,auth,extensions
as $$
declare v_ref public.ironx_v2_referrals%rowtype; v_code text; v_codes jsonb:='[]'::jsonb; v_uid uuid := (select auth.uid()); v_beneficiary uuid;
begin
  if v_uid is null or p_discount_percent not between 1 and 100 then raise exception 'Invalid review request' using errcode='22023'; end if;
  select * into v_ref from public.ironx_v2_referrals where id=p_referral_id and status='pending_review' for update;
  if not found or not (public.ironx_is_admin() or public.ironx_is_assigned_coach(coalesce(v_ref.invited_id,v_ref.inviter_id))) then
    raise exception 'Assigned coach or administrator review required' using errcode='42501';
  end if;
  update public.ironx_v2_referrals set status='approved',reviewed_by=v_uid,reviewed_at=now() where id=p_referral_id;
  foreach v_beneficiary in array array[v_ref.inviter_id,v_ref.invited_id] loop
    v_code := 'IXV-'||upper(encode(extensions.gen_random_bytes(8),'hex'));
    insert into public.ironx_v2_vouchers(referral_id,beneficiary_id,code_hash,discount_percent,expires_at)
    values(p_referral_id,v_beneficiary,encode(extensions.digest(v_code,'sha256'),'hex'),p_discount_percent,now()+interval '90 days')
    on conflict(referral_id,beneficiary_id) do nothing;
    if found then
      v_codes := v_codes || jsonb_build_array(jsonb_build_object('beneficiary_id',v_beneficiary,'voucher_code',v_code,'discount_percent',p_discount_percent));
    end if;
  end loop;
  return v_codes;
end;
$$;
create or replace function public.ironx_create_referral_code()
returns text language sql security invoker set search_path=pg_catalog,public,private
as $$ select private.ironx_create_referral_code(); $$;
create or replace function public.ironx_redeem_referral(p_code text)
returns uuid language sql security invoker set search_path=pg_catalog,public,private
as $$ select private.ironx_redeem_referral(p_code); $$;
create or replace function public.ironx_review_referral(p_referral_id uuid,p_discount_percent smallint)
returns jsonb language sql security invoker set search_path=pg_catalog,public,private
as $$ select private.ironx_review_referral(p_referral_id,p_discount_percent); $$;

create or replace function private.ironx_list_pending_referrals()
returns table(id uuid,inviter_id uuid,invited_id uuid,created_at timestamptz)
language sql stable security definer set search_path=pg_catalog,public,auth
as $$
  select r.id,r.inviter_id,r.invited_id,r.created_at
  from public.ironx_v2_referrals r
  where r.status='pending_review'
    and (public.ironx_is_admin() or exists(
      select 1 from public.ironx_coach_clients cc
      where cc.coach_id=(select auth.uid()) and cc.client_id=r.invited_id and cc.is_active=true
    ))
  order by r.created_at asc
  limit 50;
$$;
create or replace function public.ironx_list_pending_referrals()
returns table(id uuid,inviter_id uuid,invited_id uuid,created_at timestamptz)
language sql stable security invoker set search_path=pg_catalog,public,private
as $$ select * from private.ironx_list_pending_referrals(); $$;
revoke all on function private.ironx_list_pending_referrals() from public,anon;
grant execute on function private.ironx_list_pending_referrals() to authenticated;
revoke all on function public.ironx_list_pending_referrals() from public,anon;
grant execute on function public.ironx_list_pending_referrals() to authenticated;
revoke all on function private.ironx_create_referral_code() from public,anon;
revoke all on function private.ironx_redeem_referral(text) from public,anon;
revoke all on function private.ironx_review_referral(uuid,smallint) from public,anon;
grant execute on function private.ironx_create_referral_code() to authenticated;
grant execute on function private.ironx_redeem_referral(text) to authenticated;
grant execute on function private.ironx_review_referral(uuid,smallint) to authenticated;
revoke all on function public.ironx_create_referral_code() from public,anon;
revoke all on function public.ironx_redeem_referral(text) from public,anon;
revoke all on function public.ironx_review_referral(uuid,smallint) from public,anon;
grant execute on function public.ironx_create_referral_code() to authenticated;
grant execute on function public.ironx_redeem_referral(text) to authenticated;
grant execute on function public.ironx_review_referral(uuid,smallint) to authenticated;


-- Voucher-aware payment submission. Clients cannot choose the amount or mark a voucher used directly.
alter table public.ironx_payment_records add column if not exists package_code text;
alter table public.ironx_payment_records add column if not exists voucher_id uuid references public.ironx_v2_vouchers(id) on delete set null;
drop index if exists public.ironx_payment_records_voucher_once_uidx;
create unique index ironx_payment_records_voucher_once_uidx
  on public.ironx_payment_records(voucher_id) where voucher_id is not null and status in ('pending','verified');
alter table public.ironx_payment_records
  drop constraint if exists ironx_payment_records_amount_egp_check,
  add constraint ironx_payment_records_amount_egp_check check (amount_egp >= 0);
alter table public.ironx_payment_records
  drop constraint if exists ironx_payment_records_package_price_check,
  add constraint ironx_payment_records_package_price_check check (
    package_code is null
    or (package_code='A7A' and amount_egp<=250)
    or (package_code='3ANTEL ALMA7ALA' and amount_egp<=500)
    or (package_code='GORILLA' and amount_egp<=800)
  );
revoke insert on public.ironx_payment_records from authenticated;
revoke insert (user_id,package_code,amount_egp,payment_method,reference_note,status) on public.ironx_payment_records from authenticated;

create or replace function private.ironx_submit_payment(
  p_package_code text,p_payment_method text,p_reference_note text default '',p_voucher_code text default null
) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,auth,extensions
as $$
declare
  v_uid uuid := (select auth.uid());
  v_base numeric(10,2);
  v_amount numeric(10,2);
  v_voucher public.ironx_v2_vouchers%rowtype;
  v_payment_id uuid;
  v_voucher_id uuid;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  v_base := case p_package_code when 'A7A' then 250 when '3ANTEL ALMA7ALA' then 500 when 'GORILLA' then 800 else null end;
  if v_base is null then raise exception 'Invalid package' using errcode='22023'; end if;
  if p_payment_method is null or p_payment_method not in ('instapay','wallet','cash','other') then raise exception 'Invalid payment method' using errcode='22023'; end if;
  if length(coalesce(p_reference_note,''))>160 then raise exception 'Payment note is too long' using errcode='22023'; end if;
  v_amount := v_base;
  if nullif(trim(p_voucher_code),'') is not null then
    if p_voucher_code !~ '^IXV-[0-9A-F]{16}$' then raise exception 'Invalid voucher code' using errcode='22023'; end if;
    select * into v_voucher from public.ironx_v2_vouchers
    where beneficiary_id=v_uid
      and code_hash=encode(extensions.digest(upper(trim(p_voucher_code)),'sha256'),'hex')
      and redeemed_at is null and expires_at>now()
    for update;
    if not found then raise exception 'Voucher invalid, expired, already used, or not assigned to this account' using errcode='22023'; end if;
    v_voucher_id := v_voucher.id;
    v_amount := round(v_base*(100-v_voucher.discount_percent)/100.0,2);
  end if;
  insert into public.ironx_payment_records(user_id,package_code,voucher_id,amount_egp,payment_method,reference_note,status)
  values(v_uid,p_package_code,v_voucher_id,v_amount,p_payment_method,coalesce(trim(p_reference_note),''),'pending')
  returning id into v_payment_id;
  if v_voucher_id is not null then
    update public.ironx_v2_vouchers set redeemed_at=now() where id=v_voucher_id and redeemed_at is null;
    if not found then raise exception 'Voucher was already redeemed' using errcode='23505'; end if;
  end if;
  return jsonb_build_object('ok',true,'payment_id',v_payment_id,'package_code',p_package_code,'amount_egp',v_amount,'discount_percent',coalesce(v_voucher.discount_percent,0));
end;
$$;
create or replace function public.ironx_submit_payment(
  p_package_code text,p_payment_method text,p_reference_note text default '',p_voucher_code text default null
) returns jsonb language sql security invoker set search_path=pg_catalog,public,private
as $$ select private.ironx_submit_payment(p_package_code,p_payment_method,p_reference_note,p_voucher_code); $$;
revoke all on function private.ironx_submit_payment(text,text,text,text) from public,anon;
grant execute on function private.ironx_submit_payment(text,text,text,text) to authenticated;
revoke all on function public.ironx_submit_payment(text,text,text,text) from public,anon;
grant execute on function public.ironx_submit_payment(text,text,text,text) to authenticated;


create or replace function private.ironx_release_rejected_voucher()
returns trigger language plpgsql security definer set search_path=pg_catalog,public
as $$
begin
  if old.status='pending' and new.status='rejected' and new.voucher_id is not null then
    update public.ironx_v2_vouchers set redeemed_at=null
    where id=new.voucher_id and beneficiary_id=new.user_id;
  end if;
  return new;
end;
$$;
revoke all on function private.ironx_release_rejected_voucher() from public,anon,authenticated;
drop trigger if exists ironx_release_rejected_voucher_trigger on public.ironx_payment_records;
create trigger ironx_release_rejected_voucher_trigger
  after update of status on public.ironx_payment_records
  for each row execute function private.ironx_release_rejected_voucher();

commit;
