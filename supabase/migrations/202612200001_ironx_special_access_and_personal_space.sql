-- IRONX Special Full Access: single-use, non-expiring code + private Personal Space.
-- Additive only. Review and apply to the intended Supabase project explicitly.
begin;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

alter table public.profiles
  add column if not exists gender text not null default 'male';
alter table public.profiles
  drop constraint if exists profiles_gender_check;
alter table public.profiles
  add constraint profiles_gender_check check (gender in ('male','female'));

-- Preserve the existing signup trigger while persisting the selected avatar gender.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, role, gender)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1), 'Member'),
    'client',
    case when new.raw_user_meta_data ->> 'gender' = 'female' then 'female' else 'male' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create table if not exists public.ironx_special_access_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid not null references public.profiles(id) on delete restrict,
  redeemed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  redeemed_at timestamptz,
  check ((redeemed_by is null and redeemed_at is null) or (redeemed_by is not null and redeemed_at is not null))
);

create table if not exists public.ironx_special_access_grants (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  activation_code_id uuid not null unique references public.ironx_special_access_codes(id) on delete restrict,
  granted_by uuid not null references public.profiles(id) on delete restrict,
  granted_at timestamptz not null default now(),
  access_flags jsonb not null default '{"full_app":true,"personal_space":true}'::jsonb
    check (access_flags @> '{"full_app":true,"personal_space":true}'::jsonb)
);

create index if not exists ironx_special_codes_creator_idx on public.ironx_special_access_codes(created_by, created_at desc);
alter table public.ironx_special_access_codes enable row level security;
alter table public.ironx_special_access_grants enable row level security;
revoke all on public.ironx_special_access_codes from public, anon, authenticated;
revoke all on public.ironx_special_access_grants from public, anon, authenticated;
create policy ironx_special_grants_read_own on public.ironx_special_access_grants
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.ironx_special_access_grants to authenticated;

create table if not exists public.ironx_personal_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default '' check (char_length(title) <= 100),
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.ironx_personal_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  due_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.ironx_personal_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  mood text not null check (mood in ('good','okay','low','stressed','tired')),
  note text not null default '' check (char_length(note) <= 1000),
  created_at timestamptz not null default now()
);
create table if not exists public.ironx_special_messages (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete restrict,
  body text not null check (char_length(body) between 1 and 2000),
  visible_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists ironx_personal_notes_owner_idx on public.ironx_personal_notes(user_id, updated_at desc);
create index if not exists ironx_personal_tasks_owner_idx on public.ironx_personal_tasks(user_id, completed_at, due_at);
create index if not exists ironx_personal_checkins_owner_idx on public.ironx_personal_checkins(user_id, created_at desc);
create index if not exists ironx_special_messages_member_idx on public.ironx_special_messages(member_id, visible_at, created_at desc);

alter table public.ironx_personal_notes enable row level security;
alter table public.ironx_personal_tasks enable row level security;
alter table public.ironx_personal_checkins enable row level security;
alter table public.ironx_special_messages enable row level security;
revoke all on public.ironx_personal_notes, public.ironx_personal_tasks,
  public.ironx_personal_checkins, public.ironx_special_messages from public, anon, authenticated;

create policy ironx_personal_notes_owner on public.ironx_personal_notes
  for all to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.ironx_special_access_grants g where g.user_id = (select auth.uid())
  ));
create policy ironx_personal_tasks_owner on public.ironx_personal_tasks
  for all to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.ironx_special_access_grants g where g.user_id = (select auth.uid())
  ));
create policy ironx_personal_checkins_owner on public.ironx_personal_checkins
  for all to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.ironx_special_access_grants g where g.user_id = (select auth.uid())
  ));
create policy ironx_special_messages_participants on public.ironx_special_messages
  for select to authenticated using (
    (member_id = (select auth.uid()) and visible_at <= now())
    or sender_id = (select auth.uid())
    or (select public.ironx_is_admin())
  );
create policy ironx_special_messages_coach_insert on public.ironx_special_messages
  for insert to authenticated with check (
    sender_id = (select auth.uid())
    and (select public.ironx_user_role((select auth.uid()))) in ('coach','admin')
    and ((select public.ironx_is_admin()) or (select public.ironx_is_assigned_coach(member_id)))
    and exists (select 1 from public.ironx_special_access_grants g where g.user_id = member_id)
  );
grant select, insert, update, delete on public.ironx_personal_notes to authenticated;
grant select, insert, update, delete on public.ironx_personal_tasks to authenticated;
grant select, insert on public.ironx_personal_checkins to authenticated;
grant select, insert on public.ironx_special_messages to authenticated;

create or replace function private.ironx_create_special_access_code_internal()
returns table(code text, created_at timestamptz)
language plpgsql
security definer
set search_path = pg_catalog, public, auth, extensions
as $$
declare
  v_uid uuid := (select auth.uid());
  v_role text;
  v_code text;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select p.role into v_role from public.profiles p where p.id = v_uid;
  if coalesce(v_role,'') not in ('coach','admin') then raise exception 'Coach access required' using errcode = '42501'; end if;
  v_code := 'IXS-' || upper(encode(extensions.gen_random_bytes(12),'hex'));
  insert into public.ironx_special_access_codes(code_hash,created_by)
  values (encode(extensions.digest(v_code,'sha256'),'hex'),v_uid)
  returning ironx_special_access_codes.created_at into created_at;
  code := v_code;
  return next;
end;
$$;

create or replace function private.ironx_redeem_special_access_code_internal(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth, extensions
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text := upper(btrim(coalesce(p_code,'')));
  v_hash text;
  v_row public.ironx_special_access_codes%rowtype;
  v_attempt public.ironx_activation_attempt_limits%rowtype;
  v_failures integer;
  v_now timestamptz := clock_timestamp();
begin
  if v_uid is null then return jsonb_build_object('ok',false,'message','Sign in required'); end if;
  if exists (select 1 from public.ironx_special_access_grants g where g.user_id = v_uid) then
    return jsonb_build_object('ok',true,'kind','special_full_access','already_active',true);
  end if;
  if v_code !~ '^IXS-[0-9A-F]{24}$' then
    return jsonb_build_object('ok',false,'message','Invalid code');
  end if;
  insert into public.ironx_activation_attempt_limits(user_id) values (v_uid) on conflict (user_id) do nothing;
  select * into v_attempt from public.ironx_activation_attempt_limits where user_id=v_uid for update;
  if v_attempt.locked_until is not null and v_attempt.locked_until > v_now then
    return jsonb_build_object('ok',false,'message','Too many attempts. Try again later.','retry_after_seconds',greatest(1,ceil(extract(epoch from (v_attempt.locked_until-v_now)))::integer));
  end if;
  if v_attempt.window_started_at <= v_now - interval '15 minutes' or (v_attempt.locked_until is not null and v_attempt.locked_until <= v_now) then
    update public.ironx_activation_attempt_limits set failed_attempts=0,window_started_at=v_now,locked_until=null,updated_at=v_now where user_id=v_uid;
    v_attempt.failed_attempts := 0;
  end if;
  v_hash := encode(extensions.digest(v_code,'sha256'),'hex');
  select * into v_row from public.ironx_special_access_codes where code_hash=v_hash for update;
  if not found or v_row.redeemed_at is not null then
    v_failures := v_attempt.failed_attempts + 1;
    update public.ironx_activation_attempt_limits set failed_attempts=least(v_failures,5),locked_until=case when v_failures>=5 then v_now+interval '15 minutes' else null end,updated_at=v_now where user_id=v_uid;
    return jsonb_build_object('ok',false,'message',case when v_failures>=5 then 'Too many attempts. Try again later.' else 'Invalid or already used code' end,'remaining_attempts',greatest(0,5-v_failures));
  end if;
  update public.ironx_special_access_codes set redeemed_by=v_uid,redeemed_at=v_now where id=v_row.id and redeemed_at is null;
  if not found then return jsonb_build_object('ok',false,'message','Code already used'); end if;
  insert into public.ironx_special_access_grants(user_id,activation_code_id,granted_by)
  values(v_uid,v_row.id,v_row.created_by);
  return jsonb_build_object('ok',true,'kind','special_full_access','full_app_unlocked',true,'personal_space_unlocked',true);
end;
$$;

create or replace function public.ironx_create_special_access_code()
returns table(code text, created_at timestamptz)
language sql
security invoker
set search_path = pg_catalog, public, private
as $$ select * from private.ironx_create_special_access_code_internal(); $$;
create or replace function public.ironx_redeem_special_access_code(p_code text)
returns jsonb
language sql
security invoker
set search_path = pg_catalog, public, private
as $$ select private.ironx_redeem_special_access_code_internal(p_code); $$;

revoke all on function private.ironx_create_special_access_code_internal() from public, anon;
revoke all on function private.ironx_redeem_special_access_code_internal(text) from public, anon;
grant execute on function private.ironx_create_special_access_code_internal() to authenticated;
grant execute on function private.ironx_redeem_special_access_code_internal(text) to authenticated;
revoke all on function public.ironx_create_special_access_code() from public, anon;
revoke all on function public.ironx_redeem_special_access_code(text) from public, anon;
grant execute on function public.ironx_create_special_access_code() to authenticated;
grant execute on function public.ironx_redeem_special_access_code(text) to authenticated;

commit;
