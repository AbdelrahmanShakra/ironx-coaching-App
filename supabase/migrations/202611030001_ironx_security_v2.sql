begin;

-- Assignment is the single source of truth for coach access.
create table if not exists public.ironx_coach_clients (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.profiles(id) on delete cascade,
  client_id uuid not null unique references public.profiles(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null,
  is_active boolean not null default true,
  assigned_at timestamptz not null default now(),
  constraint ironx_coach_clients_different_users check (coach_id <> client_id)
);
create index if not exists ironx_coach_clients_coach_idx
  on public.ironx_coach_clients(coach_id, is_active);

-- Backfill assignments from the canonical plan tables.
with existing_assignments as (
  select member_id as client_id, coach_id, created_at
  from public.workout_plans
  where coach_id is not null
  union all
  select member_id as client_id, coach_id, created_at
  from public.nutrition_plans
  where coach_id is not null
),
ranked as (
  select client_id, coach_id,
    row_number() over (
      partition by client_id
      order by created_at desc nulls last, coach_id
    ) as rn
  from existing_assignments
  where exists (
    select 1 from public.profiles p
    where p.id = existing_assignments.coach_id
      and p.role in ('coach', 'admin')
  )
)
insert into public.ironx_coach_clients(coach_id, client_id, assigned_by)
select coach_id, client_id, coach_id
from ranked
where rn = 1
on conflict (client_id) do nothing;

alter table public.progress_checkins
  add column if not exists created_by uuid references public.profiles(id) on delete set null;

-- Security-definer helpers avoid recursive RLS evaluation.
create or replace function public.ironx_user_role(target_user uuid)
returns text language sql stable security definer
set search_path = pg_catalog, public
as $$
  select p.role from public.profiles p where p.id = target_user limit 1;
$$;

create or replace function public.ironx_is_admin()
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

create or replace function public.ironx_is_assigned_coach(target_client uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from public.ironx_coach_clients cc
    where cc.coach_id = (select auth.uid())
      and cc.client_id = target_client
      and cc.is_active = true
  );
$$;

revoke all on function public.ironx_user_role(uuid) from public, anon;
revoke all on function public.ironx_is_admin() from public, anon;
revoke all on function public.ironx_is_assigned_coach(uuid) from public, anon;
revoke all on function public.ironx_is_coach() from public, anon;
grant execute on function public.ironx_user_role(uuid) to authenticated;
grant execute on function public.ironx_is_admin() to authenticated;
grant execute on function public.ironx_is_assigned_coach(uuid) to authenticated;

-- Drop all previous policies on the canonical tables. PostgreSQL ORs permissive policies.
do $$
declare
  tbl text;
  pol record;
begin
  foreach tbl in array array[
    'profiles', 'workout_plans', 'nutrition_plans', 'memberships',
    'coach_messages', 'progress_checkins', 'ironx_coach_clients',
    'ironx_v2_points_ledger'
  ]
  loop
    for pol in
      select policyname from pg_policies
      where schemaname = 'public' and tablename = tbl
    loop
      execute format('drop policy if exists %I on public.%I', pol.policyname, tbl);
    end loop;
  end loop;
end $$;

alter table public.ironx_coach_clients enable row level security;
alter table public.profiles enable row level security;
alter table public.workout_plans enable row level security;
alter table public.nutrition_plans enable row level security;
alter table public.memberships enable row level security;
alter table public.coach_messages enable row level security;
alter table public.progress_checkins enable row level security;
alter table public.ironx_v2_points_ledger enable row level security;

-- Assignments: participants can see their own assignment; only admins can manage it.
create policy ironx_assignments_read on public.ironx_coach_clients
for select to authenticated
using (coach_id = (select auth.uid()) or client_id = (select auth.uid()) or public.ironx_is_admin());
create policy ironx_assignments_admin_manage on public.ironx_coach_clients
for all to authenticated
using (public.ironx_is_admin())
with check (public.ironx_is_admin());

-- Profiles: self, assigned coach, or admin.
create policy ironx_profiles_read_scoped on public.profiles
for select to authenticated
using (
  id = (select auth.uid())
  or public.ironx_is_assigned_coach(id)
  or public.ironx_is_admin()
);
create policy ironx_profiles_insert_self on public.profiles
for insert to authenticated
with check (id = (select auth.uid()) and role in ('member', 'client'));
create policy ironx_profiles_admin_insert on public.profiles
for insert to authenticated
with check (public.ironx_is_admin());
create policy ironx_profiles_update_self on public.profiles
for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));
create policy ironx_profiles_admin_update on public.profiles
for update to authenticated
using (public.ironx_is_admin())
with check (public.ironx_is_admin());

create or replace function public.ironx_protect_profile_role()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.ironx_is_admin() then
    raise exception 'Only an administrator can change account roles';
  end if;
  return new;
end;
$$;
drop trigger if exists ironx_protect_profile_role_trigger on public.profiles;
create trigger ironx_protect_profile_role_trigger
before update on public.profiles
for each row execute function public.ironx_protect_profile_role();

-- Workout plans: members read their own; coaches need an active assignment.
create policy ironx_workout_plans_read_scoped on public.workout_plans
for select to authenticated
using (
  member_id = (select auth.uid())
  or public.ironx_is_assigned_coach(member_id)
  or public.ironx_is_admin()
);
create policy ironx_workout_plans_staff_insert on public.workout_plans
for insert to authenticated
with check (
  public.ironx_is_admin()
  or (coach_id = (select auth.uid()) and public.ironx_is_assigned_coach(member_id))
);
create policy ironx_workout_plans_staff_update on public.workout_plans
for update to authenticated
using (
  public.ironx_is_admin()
  or (coach_id = (select auth.uid()) and public.ironx_is_assigned_coach(member_id))
)
with check (
  public.ironx_is_admin()
  or (coach_id = (select auth.uid()) and public.ironx_is_assigned_coach(member_id))
);
create policy ironx_workout_plans_staff_delete on public.workout_plans
for delete to authenticated
using (
  public.ironx_is_admin()
  or (coach_id = (select auth.uid()) and public.ironx_is_assigned_coach(member_id))
);

-- Nutrition plans use the same assignment boundary.
create policy ironx_nutrition_plans_read_scoped on public.nutrition_plans
for select to authenticated
using (
  member_id = (select auth.uid())
  or public.ironx_is_assigned_coach(member_id)
  or public.ironx_is_admin()
);
create policy ironx_nutrition_plans_staff_insert on public.nutrition_plans
for insert to authenticated
with check (
  public.ironx_is_admin()
  or (coach_id = (select auth.uid()) and public.ironx_is_assigned_coach(member_id))
);
create policy ironx_nutrition_plans_staff_update on public.nutrition_plans
for update to authenticated
using (
  public.ironx_is_admin()
  or (coach_id = (select auth.uid()) and public.ironx_is_assigned_coach(member_id))
)
with check (
  public.ironx_is_admin()
  or (coach_id = (select auth.uid()) and public.ironx_is_assigned_coach(member_id))
);
create policy ironx_nutrition_plans_staff_delete on public.nutrition_plans
for delete to authenticated
using (
  public.ironx_is_admin()
  or (coach_id = (select auth.uid()) and public.ironx_is_assigned_coach(member_id))
);

-- Memberships: owner/staff can read; only admins can change records directly.
create policy ironx_memberships_read_scoped on public.memberships
for select to authenticated
using (
  member_id = (select auth.uid())
  or public.ironx_is_assigned_coach(member_id)
  or public.ironx_is_admin()
);
create policy ironx_memberships_admin_manage on public.memberships
for all to authenticated
using (public.ironx_is_admin())
with check (public.ironx_is_admin());

-- Messages are stored against the member account; sender_id identifies the author.
create policy ironx_messages_read_participants on public.coach_messages
for select to authenticated
using (
  member_id = (select auth.uid())
  or public.ironx_is_assigned_coach(member_id)
  or public.ironx_is_admin()
);
create policy ironx_messages_insert_assigned on public.coach_messages
for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and (
    member_id = (select auth.uid())
    or public.ironx_is_assigned_coach(member_id)
    or public.ironx_is_admin()
  )
);

-- Check-ins: member or assigned coach can create; only scoped parties can read.
create policy ironx_checkins_read_scoped on public.progress_checkins
for select to authenticated
using (
  member_id = (select auth.uid())
  or public.ironx_is_assigned_coach(member_id)
  or public.ironx_is_admin()
);
create policy ironx_checkins_insert_scoped on public.progress_checkins
for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (
    member_id = (select auth.uid())
    or public.ironx_is_assigned_coach(member_id)
    or public.ironx_is_admin()
  )
);
create policy ironx_checkins_admin_update on public.progress_checkins
for update to authenticated
using (public.ironx_is_admin())
with check (public.ironx_is_admin());

-- Points are server-awarded and read-only to clients.
create policy ironx_points_read_own on public.ironx_v2_points_ledger
for select to authenticated
using (user_id = (select auth.uid()));
revoke insert, update, delete, truncate, references, trigger
on public.ironx_v2_points_ledger from anon, authenticated;

-- Revoke anonymous access; authenticated operations are constrained by RLS.
revoke all on table
  public.profiles, public.workout_plans, public.nutrition_plans,
  public.memberships, public.coach_messages, public.progress_checkins,
  public.ironx_coach_clients, public.ironx_v2_points_ledger
from anon;

grant select, insert, update, delete on table
  public.profiles, public.workout_plans, public.nutrition_plans,
  public.memberships, public.coach_messages, public.progress_checkins,
  public.ironx_coach_clients
to authenticated;
grant select on public.ironx_v2_points_ledger to authenticated;

commit;
