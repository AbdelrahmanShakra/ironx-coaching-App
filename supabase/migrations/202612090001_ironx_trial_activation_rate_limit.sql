begin;

create table if not exists public.ironx_activation_attempt_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  failed_attempts integer not null default 0
    check (failed_attempts between 0 and 5),
  window_started_at timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.ironx_activation_attempt_limits enable row level security;
revoke all on public.ironx_activation_attempt_limits from public, anon, authenticated;

create or replace function public.redeem_ironx_trial_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code public.trial_access_codes%rowtype;
  v_limit public.ironx_activation_attempt_limits%rowtype;
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_normalized_code text := upper(btrim(coalesce(p_code, '')));
  v_next_attempts integer;
  v_retry integer;
begin
  if v_uid is null then
    return pg_catalog.jsonb_build_object(
      'ok', false, 'message', 'Sign in required'
    );
  end if;

  if v_normalized_code = '' then
    return pg_catalog.jsonb_build_object(
      'ok', false, 'message', 'Invalid code'
    );
  end if;

  insert into public.ironx_activation_attempt_limits(user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  select * into v_limit
  from public.ironx_activation_attempt_limits
  where user_id = v_uid
  for update;

  if v_limit.locked_until is not null and v_limit.locked_until > v_now then
    v_retry := greatest(
      1,
      ceil(extract(epoch from (v_limit.locked_until - v_now)))::integer
    );
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'message', 'Too many attempts. Try again later.',
      'retry_after_seconds', v_retry
    );
  end if;

  if v_limit.window_started_at <= v_now - interval '15 minutes'
     or (v_limit.locked_until is not null and v_limit.locked_until <= v_now) then
    update public.ironx_activation_attempt_limits
    set failed_attempts = 0,
        window_started_at = v_now,
        locked_until = null,
        updated_at = v_now
    where user_id = v_uid;

    v_limit.failed_attempts := 0;
  end if;

  if exists (
    select 1
    from public.trial_redemptions
    where user_id = v_uid
  ) then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'message', 'Account already redeemed a trial'
    );
  end if;

  select * into v_code
  from public.trial_access_codes
  where upper(code) = v_normalized_code
  for update;

  if not found
     or v_code.redeemed_at is not null
     or (v_code.expires_at is not null and v_code.expires_at <= v_now)
     or v_code.duration_days is null
     or v_code.duration_days <= 0 then

    v_next_attempts := v_limit.failed_attempts + 1;

    update public.ironx_activation_attempt_limits
    set failed_attempts = v_next_attempts,
        locked_until = case
          when v_next_attempts >= 5 then v_now + interval '15 minutes'
          else null
        end,
        updated_at = v_now
    where user_id = v_uid;

    if v_next_attempts >= 5 then
      return pg_catalog.jsonb_build_object(
        'ok', false,
        'message', 'Too many attempts. Try again later.',
        'retry_after_seconds', 900
      );
    end if;

    return pg_catalog.jsonb_build_object(
      'ok', false,
      'message', 'Invalid, expired, or already used code',
      'remaining_attempts', 5 - v_next_attempts
    );
  end if;

  insert into public.trial_redemptions(
    user_id, code_id, starts_at, expires_at, status
  )
  values (
    v_uid,
    v_code.id,
    v_now,
    v_now + pg_catalog.make_interval(days => v_code.duration_days),
    'active'
  );

  update public.trial_access_codes
  set redeemed_at = v_now,
      redeemed_by = v_uid
  where id = v_code.id;

  update public.ironx_activation_attempt_limits
  set failed_attempts = 0,
      window_started_at = v_now,
      locked_until = null,
      updated_at = v_now
  where user_id = v_uid;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'expires_at', v_now + pg_catalog.make_interval(days => v_code.duration_days),
    'duration_days', v_code.duration_days
  );

exception
  when unique_violation then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'message', 'Account already redeemed a trial or code already used'
    );
end;
$$;

revoke all on function public.redeem_ironx_trial_code(text) from public, anon;
grant execute on function public.redeem_ironx_trial_code(text) to authenticated;

commit;
