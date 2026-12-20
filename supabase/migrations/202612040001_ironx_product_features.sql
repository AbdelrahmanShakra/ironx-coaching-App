-- IRONX product features (additive, isolated tables).
-- IMPORTANT: Run the read-only diagnostic first and review this migration against
-- the target project's real schema. Do not apply blindly to production.

create table if not exists public.ironx_food_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  logged_at timestamptz not null default now(),
  meal_type text not null check (meal_type in ('breakfast','lunch','dinner','snack')),
  food_name text not null check (char_length(trim(food_name)) between 1 and 160),
  quantity text not null default '',
  calories integer check (calories is null or calories between 0 and 10000),
  protein_g numeric(7,2) check (protein_g is null or protein_g between 0 and 1000),
  carbs_g numeric(7,2) check (carbs_g is null or carbs_g between 0 and 1000),
  fat_g numeric(7,2) check (fat_g is null or fat_g between 0 and 1000),
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists ironx_food_logs_user_date_idx
  on public.ironx_food_logs(user_id, logged_at desc);

create table if not exists public.ironx_progress_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null unique,
  captured_at date not null default current_date,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists ironx_progress_photos_user_date_idx
  on public.ironx_progress_photos(user_id, captured_at desc);

create table if not exists public.ironx_payment_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount_egp numeric(10,2) not null check (amount_egp > 0),
  payment_method text not null check (payment_method in ('instapay','wallet','cash','other')),
  reference_note text not null default '',
  status text not null default 'pending' check (status in ('pending','verified','rejected','refunded')),
  verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists ironx_payment_records_user_date_idx
  on public.ironx_payment_records(user_id, created_at desc);

create table if not exists public.ironx_activation_batches (
  id uuid primary key default gen_random_uuid(),
  plan_code text not null check (plan_code in ('A7A','3ANTEL ALMA7ALA','GORILLA')),
  code_count integer not null check (code_count between 1 and 100),
  expires_at timestamptz not null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.ironx_exercise_favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  exercise_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, exercise_id)
);

-- Add richer coaching metadata without replacing existing exercise records.
do $$
begin
  if to_regclass('public.ironx_exercise_library') is not null then
    alter table public.ironx_exercise_library
      add column if not exists secondary_muscles text[] not null default '{}',
      add column if not exists breathing_en text not null default '',
      add column if not exists breathing_ar text not null default '',
      add column if not exists safety_notes_en text not null default '',
      add column if not exists safety_notes_ar text not null default '',
      add column if not exists alternatives text[] not null default '{}';
  end if;
end $$;

-- Ensure the assignment helper dependencies exist even when this migration is
-- deployed independently after the core schema.
create table if not exists public.ironx_coach_clients (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.profiles(id) on delete cascade,
  client_id uuid not null unique references public.profiles(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null,
  is_active boolean not null default true,
  assigned_at timestamptz not null default now(),
  check (coach_id <> client_id)
);

create or replace function public.ironx_is_admin()
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$
  select exists (select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin');
$$;

create or replace function public.ironx_is_assigned_coach(target_client uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$
  select exists (select 1 from public.ironx_coach_clients cc
    where cc.coach_id = (select auth.uid())
      and cc.client_id = target_client and cc.is_active = true);
$$;

revoke all on function public.ironx_is_admin() from public, anon;
revoke all on function public.ironx_is_assigned_coach(uuid) from public, anon;
grant execute on function public.ironx_is_admin() to authenticated;
grant execute on function public.ironx_is_assigned_coach(uuid) to authenticated;

-- Shared staff predicate; role changes remain controlled by the existing role policy.
create or replace function public.ironx_is_staff()
returns boolean
language sql stable security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role in ('coach','admin')
  );
$$;
revoke all on function public.ironx_is_staff() from public, anon;
grant execute on function public.ironx_is_staff() to authenticated;

alter table public.ironx_food_logs enable row level security;
alter table public.ironx_progress_photos enable row level security;
alter table public.ironx_payment_records enable row level security;
alter table public.ironx_activation_batches enable row level security;
alter table public.ironx_exercise_favorites enable row level security;

-- Food logs: owner CRUD; assigned coach/admin read only.
drop policy if exists ironx_food_logs_owner on public.ironx_food_logs;
create policy ironx_food_logs_owner on public.ironx_food_logs
for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists ironx_food_logs_staff_read on public.ironx_food_logs;
create policy ironx_food_logs_staff_read on public.ironx_food_logs
for select to authenticated using (
  public.ironx_is_admin() or public.ironx_is_assigned_coach(user_id)
);

-- Progress photos metadata: owner CRUD; assigned coach/admin may view metadata.
drop policy if exists ironx_progress_photos_owner on public.ironx_progress_photos;
create policy ironx_progress_photos_owner on public.ironx_progress_photos
for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists ironx_progress_photos_staff_read on public.ironx_progress_photos;
create policy ironx_progress_photos_staff_read on public.ironx_progress_photos
for select to authenticated using (
  public.ironx_is_admin() or public.ironx_is_assigned_coach(user_id)
);

-- Payments: users can submit and view their own records; only admin can verify/update.
drop policy if exists ironx_payments_read_scoped on public.ironx_payment_records;
create policy ironx_payments_read_scoped on public.ironx_payment_records
for select to authenticated using (user_id = auth.uid() or public.ironx_is_admin());
drop policy if exists ironx_payments_member_insert on public.ironx_payment_records;
create policy ironx_payments_member_insert on public.ironx_payment_records
for insert to authenticated with check (user_id = auth.uid() and status = 'pending');
drop policy if exists ironx_payments_admin_update on public.ironx_payment_records;
create policy ironx_payments_admin_update on public.ironx_payment_records
for update to authenticated using (public.ironx_is_admin())
with check (public.ironx_is_admin());

-- Activation batch metadata is admin-only. Plaintext codes are returned only once by RPC.
drop policy if exists ironx_activation_batches_admin on public.ironx_activation_batches;
create policy ironx_activation_batches_admin on public.ironx_activation_batches
for all to authenticated using (public.ironx_is_admin())
with check (public.ironx_is_admin());

-- Exercise favorites belong to the signed-in user.
drop policy if exists ironx_exercise_favorites_owner on public.ironx_exercise_favorites;
create policy ironx_exercise_favorites_owner on public.ironx_exercise_favorites
for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.ironx_food_logs, public.ironx_progress_photos,
  public.ironx_payment_records, public.ironx_activation_batches,
  public.ironx_exercise_favorites from anon;
grant select, insert, update, delete on public.ironx_food_logs to authenticated;
grant select, insert, update, delete on public.ironx_progress_photos to authenticated;
revoke insert on public.ironx_payment_records from authenticated;
grant select, update on public.ironx_payment_records to authenticated;
grant insert (user_id, amount_egp, payment_method, reference_note, status)
  on public.ironx_payment_records to authenticated;
grant select, insert, update, delete on public.ironx_exercise_favorites to authenticated;
grant select, insert, update, delete on public.ironx_activation_batches to authenticated;

-- Creates exactly 20 codes by default, valid for five minutes, and returns plaintext once.
-- Existing redeem_ironx_code() continues to validate the SHA-256 hash.
create or replace function public.ironx_rotate_activation_codes(
  input_plan_code text,
  input_count integer default 20
)
returns table (code text, expires_at timestamptz)
language plpgsql security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_expires timestamptz := now() + interval '5 minutes';
  v_code text;
  v_batch uuid;
begin
  if auth.uid() is null or not public.ironx_is_admin() then
    raise exception 'Administrator access required';
  end if;
  if input_plan_code not in ('A7A','3ANTEL ALMA7ALA','GORILLA') then
    raise exception 'Invalid plan code';
  end if;
  if input_count is null or input_count < 1 or input_count > 100 then
    raise exception 'Code count must be between 1 and 100';
  end if;

  insert into public.ironx_activation_batches(plan_code, code_count, expires_at, created_by)
  values (input_plan_code, input_count, v_expires, auth.uid())
  returning id into v_batch;

  for i in 1..input_count loop
    v_code := upper(encode(extensions.gen_random_bytes(6), 'hex'));
    insert into public.activation_codes(code_hash, plan_code, expires_at)
    values (encode(extensions.digest(v_code, 'sha256'), 'hex'), input_plan_code, v_expires);
    code := v_code;
    expires_at := v_expires;
    return next;
  end loop;
end;
$$;
revoke all on function public.ironx_rotate_activation_codes(text, integer) from public, anon;
grant execute on function public.ironx_rotate_activation_codes(text, integer) to authenticated;

-- Private bucket for progress images. Object paths must start with the owner's UUID.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ironx-progress', 'ironx-progress', false, 8388608,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 8388608,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists ironx_progress_storage_owner_read on storage.objects;
create policy ironx_progress_storage_owner_read on storage.objects
for select to authenticated using (
  bucket_id = 'ironx-progress'
  and (storage.foldername(name))[1] = auth.uid()::text
);
drop policy if exists ironx_progress_storage_coach_read on storage.objects;
create policy ironx_progress_storage_coach_read on storage.objects
for select to authenticated using (
  bucket_id = 'ironx-progress'
  and (
    public.ironx_is_admin()
    or public.ironx_is_assigned_coach(
      case
        when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then ((storage.foldername(name))[1])::uuid
        else null
      end
    )
  )
);
drop policy if exists ironx_progress_storage_owner_insert on storage.objects;
create policy ironx_progress_storage_owner_insert on storage.objects
for insert to authenticated with check (
  bucket_id = 'ironx-progress'
  and (storage.foldername(name))[1] = auth.uid()::text
);
drop policy if exists ironx_progress_storage_owner_delete on storage.objects;
create policy ironx_progress_storage_owner_delete on storage.objects
for delete to authenticated using (
  bucket_id = 'ironx-progress'
  and (storage.foldername(name))[1] = auth.uid()::text
);
