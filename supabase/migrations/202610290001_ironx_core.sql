-- IRONX core schema. Run in Supabase SQL Editor after reviewing the target project.
-- This migration does not expose service-role credentials and keeps member data behind RLS.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  phone text,
  preferred_language text not null default 'en' check (preferred_language in ('en','ar')),
  role text not null default 'member' check (role in ('member','coach','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1), 'Member'))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_ironx on auth.users;
create trigger on_auth_user_created_ironx
after insert on auth.users for each row execute procedure public.handle_new_user();

create or replace function public.ironx_is_coach()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role in ('coach','admin')
  );
$$;

create table if not exists public.workout_plans (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id) on delete cascade,
  coach_id uuid references public.profiles(id) on delete set null,
  title text not null,
  summary text not null default '',
  plan jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.nutrition_plans (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id) on delete cascade,
  coach_id uuid references public.profiles(id) on delete set null,
  title text not null,
  summary text not null default '',
  daily_calories integer,
  daily_protein_g integer,
  plan jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id) on delete cascade,
  plan_code text not null check (plan_code in ('A7A','3ANTEL ALMA7ALA','GORILLA')),
  status text not null default 'pending' check (status in ('pending','active','expired','cancelled')),
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.activation_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  plan_code text not null check (plan_code in ('A7A','3ANTEL ALMA7ALA','GORILLA')),
  expires_at timestamptz,
  redeemed_by uuid references public.profiles(id) on delete set null,
  redeemed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.coach_messages (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);

create table if not exists public.progress_checkins (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id) on delete cascade,
  note text not null default '',
  checkin_date date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists workout_plans_member_active_idx on public.workout_plans(member_id, is_active);
create index if not exists nutrition_plans_member_active_idx on public.nutrition_plans(member_id, is_active);
create index if not exists memberships_member_created_idx on public.memberships(member_id, created_at desc);
create index if not exists coach_messages_member_created_idx on public.coach_messages(member_id, created_at);
create index if not exists progress_checkins_member_date_idx on public.progress_checkins(member_id, checkin_date desc);

alter table public.profiles enable row level security;
alter table public.workout_plans enable row level security;
alter table public.nutrition_plans enable row level security;
alter table public.memberships enable row level security;
alter table public.activation_codes enable row level security;
alter table public.coach_messages enable row level security;
alter table public.progress_checkins enable row level security;

-- Recreate policies idempotently.
drop policy if exists profiles_select_self_or_coach on public.profiles;
create policy profiles_select_self_or_coach on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.ironx_is_coach()));
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Prevent members from changing their own role via the Data API.
revoke update on public.profiles from authenticated;
grant update (display_name, phone, preferred_language, updated_at) on public.profiles to authenticated;
grant select on public.profiles to authenticated;

drop policy if exists workout_member_read on public.workout_plans;
create policy workout_member_read on public.workout_plans for select to authenticated
using (member_id = (select auth.uid()) or (select public.ironx_is_coach()));
drop policy if exists workout_coach_write on public.workout_plans;
create policy workout_coach_write on public.workout_plans for all to authenticated
using ((select public.ironx_is_coach())) with check ((select public.ironx_is_coach()));

drop policy if exists nutrition_member_read on public.nutrition_plans;
create policy nutrition_member_read on public.nutrition_plans for select to authenticated
using (member_id = (select auth.uid()) or (select public.ironx_is_coach()));
drop policy if exists nutrition_coach_write on public.nutrition_plans;
create policy nutrition_coach_write on public.nutrition_plans for all to authenticated
using ((select public.ironx_is_coach())) with check ((select public.ironx_is_coach()));

drop policy if exists membership_read_self_or_coach on public.memberships;
create policy membership_read_self_or_coach on public.memberships for select to authenticated
using (member_id = (select auth.uid()) or (select public.ironx_is_coach()));
drop policy if exists membership_coach_write on public.memberships;
create policy membership_coach_write on public.memberships for all to authenticated
using ((select public.ironx_is_coach())) with check ((select public.ironx_is_coach()));

-- No direct access to code hashes. Redemption is only through the RPC below.
revoke all on public.activation_codes from anon, authenticated;

drop policy if exists coach_messages_participants_read on public.coach_messages;
create policy coach_messages_participants_read on public.coach_messages for select to authenticated
using (member_id = (select auth.uid()) or (select public.ironx_is_coach()));
drop policy if exists coach_messages_participants_insert on public.coach_messages;
create policy coach_messages_participants_insert on public.coach_messages for insert to authenticated
with check (sender_id = (select auth.uid()) and (member_id = (select auth.uid()) or (select public.ironx_is_coach())));

drop policy if exists progress_read_self_or_coach on public.progress_checkins;
create policy progress_read_self_or_coach on public.progress_checkins for select to authenticated
using (member_id = (select auth.uid()) or (select public.ironx_is_coach()));
drop policy if exists progress_member_insert on public.progress_checkins;
create policy progress_member_insert on public.progress_checkins for insert to authenticated
with check (member_id = (select auth.uid()));
drop policy if exists progress_coach_insert on public.progress_checkins;
create policy progress_coach_insert on public.progress_checkins for insert to authenticated
with check ((select public.ironx_is_coach()));
drop policy if exists progress_coach_update on public.progress_checkins;
create policy progress_coach_update on public.progress_checkins for update to authenticated
using ((select public.ironx_is_coach())) with check ((select public.ironx_is_coach()));

grant select on public.workout_plans, public.nutrition_plans, public.memberships, public.coach_messages, public.progress_checkins to authenticated;
grant insert on public.coach_messages, public.progress_checkins to authenticated;
grant update on public.workout_plans, public.nutrition_plans, public.memberships, public.progress_checkins to authenticated;
grant delete on public.workout_plans, public.nutrition_plans, public.memberships, public.progress_checkins to authenticated;

grant execute on function public.ironx_is_coach() to authenticated;

create or replace function public.redeem_ironx_code(input_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_code public.activation_codes%rowtype;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if input_code is null or length(trim(input_code)) < 4 or length(trim(input_code)) > 64 then
    raise exception 'Invalid activation code';
  end if;
  select * into v_code from public.activation_codes
  where code_hash = encode(extensions.digest(upper(trim(input_code)), 'sha256'), 'hex')
    and redeemed_by is null
    and (expires_at is null or expires_at > now())
  for update;
  if not found then raise exception 'Code is invalid, expired, or already used'; end if;
  update public.activation_codes set redeemed_by = v_uid, redeemed_at = now() where id = v_code.id;
  insert into public.memberships(member_id, plan_code, status, starts_at)
  values (v_uid, v_code.plan_code, 'active', now());
  return jsonb_build_object('success', true, 'plan_code', v_code.plan_code);
end;
$$;
revoke all on function public.redeem_ironx_code(text) from public, anon;
grant execute on function public.redeem_ironx_code(text) to authenticated;

-- Create coach/admin roles only from SQL Editor/service-role workflows, never from the app.
-- Example for an existing user: update public.profiles set role='coach' where id='AUTH_USER_UUID';
