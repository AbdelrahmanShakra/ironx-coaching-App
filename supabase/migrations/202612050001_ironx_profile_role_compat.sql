-- Align the fresh-install profile role vocabulary with the mobile app/security policies.
-- Existing privileged roles are preserved. Legacy 'member' profiles become 'client'.
begin;

alter table public.profiles
  drop constraint if exists profiles_role_check;

update public.profiles set role = 'client' where role = 'member';

alter table public.profiles
  alter column role set default 'client';

alter table public.profiles
  add constraint profiles_role_check check (role in ('client','member','coach','admin'));

-- New auth users should be provisioned as clients, never as staff.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.profiles (id, display_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1), 'Member'),
    'client'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

commit;
