-- Production-only additive migration for paid memberships and plan-linked payments.
-- This is intentionally separate from the legacy fresh-install migration chain.
begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.ironx_activation_attempt_limits') is null
     or to_regclass('public.ironx_payment_records') is null
     or to_regprocedure('public.ironx_is_admin()') is null
     or to_regprocedure('extensions.digest(bytea,text)') is null
     or to_regprocedure('extensions.gen_random_bytes(integer)') is null then
    raise exception 'IRONX production prerequisites are missing; migration stopped';
  end if;
  if not exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid=t.tgrelid
    join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='auth' and c.relname='users'
      and t.tgname='on_auth_user_created' and not t.tgisinternal
  ) then
    raise exception 'Expected on_auth_user_created profile trigger is missing; migration stopped';
  end if;
end;
$preflight$;

create table if not exists public.ironx_water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount_ml integer not null check (amount_ml between 50 and 1000),
  logged_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists ironx_water_logs_user_date_idx
  on public.ironx_water_logs(user_id,logged_at desc);
alter table public.ironx_water_logs enable row level security;
revoke all on public.ironx_water_logs from public,anon,authenticated;
drop policy if exists ironx_water_logs_owner on public.ironx_water_logs;
create policy ironx_water_logs_owner on public.ironx_water_logs
  for all to authenticated
  using (user_id=(select auth.uid()))
  with check (user_id=(select auth.uid()));
grant select,insert,delete on public.ironx_water_logs to authenticated;

create table if not exists public.ironx_paid_activation_batches (
  id uuid primary key default gen_random_uuid(),
  plan_code text not null check (plan_code in ('A7A','3ANTEL ALMA7ALA','GORILLA')),
  code_count integer not null check (code_count between 1 and 20),
  expires_at timestamptz not null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.ironx_paid_activation_codes (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.ironx_paid_activation_batches(id) on delete cascade,
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  plan_code text not null check (plan_code in ('A7A','3ANTEL ALMA7ALA','GORILLA')),
  duration_days integer not null default 90 check (duration_days = 90),
  expires_at timestamptz not null,
  redeemed_at timestamptz,
  redeemed_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check ((redeemed_at is null and redeemed_by is null) or
         (redeemed_at is not null and redeemed_by is not null))
);

create table if not exists public.ironx_paid_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  activation_code_id uuid not null unique references public.ironx_paid_activation_codes(id),
  plan_code text not null check (plan_code in ('A7A','3ANTEL ALMA7ALA','GORILLA')),
  status text not null default 'active' check (status in ('active','expired','cancelled')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index if not exists ironx_paid_memberships_user_end_idx
  on public.ironx_paid_memberships(user_id, ends_at desc);
create index if not exists ironx_paid_activation_codes_batch_idx
  on public.ironx_paid_activation_codes(batch_id);

alter table public.ironx_paid_activation_batches enable row level security;
alter table public.ironx_paid_activation_codes enable row level security;
alter table public.ironx_paid_memberships enable row level security;

revoke all on public.ironx_paid_activation_batches,
  public.ironx_paid_activation_codes,
  public.ironx_paid_memberships from public, anon, authenticated;

drop policy if exists ironx_paid_memberships_read_own on public.ironx_paid_memberships;
create policy ironx_paid_memberships_read_own
  on public.ironx_paid_memberships
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.ironx_is_admin()));
grant select on public.ironx_paid_memberships to authenticated;

create or replace function public.ironx_rotate_activation_codes(
  input_plan_code text,
  input_count integer default 20
)
returns table (code text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_expires timestamptz := v_now + interval '5 minutes';
  v_batch uuid;
  v_code text;
  v_i integer;
begin
  if (select auth.uid()) is null or not public.ironx_is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if input_plan_code is null or input_plan_code not in ('A7A','3ANTEL ALMA7ALA','GORILLA') then
    raise exception 'Invalid plan code' using errcode = '22023';
  end if;
  if input_count is null or input_count < 1 or input_count > 20 then
    raise exception 'Code count must be between 1 and 20' using errcode = '22023';
  end if;

  insert into public.ironx_paid_activation_batches(plan_code,code_count,expires_at,created_by)
  values (input_plan_code,input_count,v_expires,(select auth.uid()))
  returning id into v_batch;

  for v_i in 1..input_count loop
    v_code := 'IX-' || pg_catalog.upper(pg_catalog.encode(extensions.gen_random_bytes(12),'hex'));
    insert into public.ironx_paid_activation_codes(
      batch_id,code_hash,plan_code,duration_days,expires_at
    ) values (
      v_batch,
      pg_catalog.encode(extensions.digest(v_code,'sha256'),'hex'),
      input_plan_code,
      90,
      v_expires
    );
    code := v_code;
    expires_at := v_expires;
    return next;
  end loop;
end;
$function$;

revoke all on function public.ironx_rotate_activation_codes(text,integer) from public, anon;
grant execute on function public.ironx_rotate_activation_codes(text,integer) to authenticated;

create or replace function public.ironx_redeem_paid_activation_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_code text := pg_catalog.upper(pg_catalog.btrim(coalesce(p_code,'')));
  v_hash text;
  v_attempt public.ironx_activation_attempt_limits%rowtype;
  v_paid public.ironx_paid_activation_codes%rowtype;
  v_starts timestamptz;
  v_ends timestamptz;
  v_failures integer;
begin
  if v_uid is null then
    return pg_catalog.jsonb_build_object('ok',false,'message','Sign in required');
  end if;
  if v_code !~ '^IX-[0-9A-F]{24}$' then
    return pg_catalog.jsonb_build_object('ok',false,'message','Invalid code');
  end if;

  insert into public.ironx_activation_attempt_limits(user_id)
  values (v_uid) on conflict (user_id) do nothing;

  select * into v_attempt
  from public.ironx_activation_attempt_limits
  where user_id = v_uid for update;

  if v_attempt.locked_until is not null and v_attempt.locked_until > v_now then
    return pg_catalog.jsonb_build_object(
      'ok',false,'message','Too many attempts. Try again later.',
      'retry_after_seconds',greatest(1,ceil(extract(epoch from (v_attempt.locked_until-v_now)))::integer)
    );
  end if;

  if v_attempt.window_started_at <= v_now - interval '15 minutes'
     or (v_attempt.locked_until is not null and v_attempt.locked_until <= v_now) then
    update public.ironx_activation_attempt_limits
    set failed_attempts=0,window_started_at=v_now,locked_until=null,updated_at=v_now
    where user_id=v_uid;
    v_attempt.failed_attempts := 0;
  end if;

  v_hash := pg_catalog.encode(extensions.digest(v_code,'sha256'),'hex');
  select * into v_paid
  from public.ironx_paid_activation_codes
  where code_hash=v_hash
  for update;

  if not found or v_paid.redeemed_at is not null or v_paid.expires_at <= v_now then
    v_failures := v_attempt.failed_attempts + 1;
    update public.ironx_activation_attempt_limits
    set failed_attempts=v_failures,
        locked_until=case when v_failures >= 5 then v_now + interval '15 minutes' else null end,
        updated_at=v_now
    where user_id=v_uid;
    return pg_catalog.jsonb_build_object(
      'ok',false,
      'message',case when v_failures >= 5 then 'Too many attempts. Try again later.' else 'Invalid, expired, or already used code' end,
      'remaining_attempts',greatest(0,5-v_failures),
      'retry_after_seconds',case when v_failures >= 5 then 900 else null end
    );
  end if;

  select greatest(v_now,coalesce(max(ends_at) filter (where status='active' and ends_at > v_now),v_now))
  into v_starts
  from public.ironx_paid_memberships
  where user_id=v_uid;
  v_ends := v_starts + pg_catalog.make_interval(days => v_paid.duration_days);

  update public.ironx_paid_activation_codes
  set redeemed_at=v_now,redeemed_by=v_uid
  where id=v_paid.id;

  insert into public.ironx_paid_memberships(
    user_id,activation_code_id,plan_code,status,starts_at,ends_at
  ) values (v_uid,v_paid.id,v_paid.plan_code,'active',v_starts,v_ends);

  update public.ironx_activation_attempt_limits
  set failed_attempts=0,window_started_at=v_now,locked_until=null,updated_at=v_now
  where user_id=v_uid;

  return pg_catalog.jsonb_build_object(
    'ok',true,'plan_code',v_paid.plan_code,'duration_days',v_paid.duration_days,
    'starts_at',v_starts,'expires_at',v_ends
  );
end;
$function$;

revoke all on function public.ironx_redeem_paid_activation_code(text) from public, anon;
grant execute on function public.ironx_redeem_paid_activation_code(text) to authenticated;

-- Link payment submissions to the fixed quarterly packages; never trust a client-supplied amount.
alter table public.ironx_payment_records
  add column if not exists package_code text;

alter table public.ironx_payment_records
  drop constraint if exists ironx_payment_records_package_code_check,
  add constraint ironx_payment_records_package_code_check
    check (package_code is null or package_code in ('A7A','3ANTEL ALMA7ALA','GORILLA')),
  drop constraint if exists ironx_payment_records_package_price_check,
  add constraint ironx_payment_records_package_price_check
    check (
      package_code is null
      or (package_code='A7A' and amount_egp=250)
      or (package_code='3ANTEL ALMA7ALA' and amount_egp=500)
      or (package_code='GORILLA' and amount_egp=800)
    );

drop policy if exists ironx_payments_insert_own_pending on public.ironx_payment_records;
create policy ironx_payments_insert_own_pending
  on public.ironx_payment_records
  for insert to authenticated
  with check (
    user_id=(select auth.uid())
    and status='pending'
    and verified_by is null
    and verified_at is null
    and (
      (package_code='A7A' and amount_egp=250)
      or (package_code='3ANTEL ALMA7ALA' and amount_egp=500)
      or (package_code='GORILLA' and amount_egp=800)
    )
  );

revoke insert on public.ironx_payment_records from authenticated;
grant insert (user_id,package_code,amount_egp,payment_method,reference_note,status)
  on public.ironx_payment_records to authenticated;

-- The legacy and replacement auth triggers both inserted/updated the same profile.
-- Keep the established handle_new_user trigger and remove only the redundant second trigger.
drop trigger if exists ironx_auth_user_profile on auth.users;

commit;
