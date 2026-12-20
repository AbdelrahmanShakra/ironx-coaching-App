-- Private profile avatars. Apply only after reviewing the existing Supabase schema.
alter table public.profiles add column if not exists avatar_path text;
grant update (avatar_path) on public.profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-avatars', 'profile-avatars', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists ironx_profile_avatar_owner_select on storage.objects;
create policy ironx_profile_avatar_owner_select on storage.objects
for select to authenticated using (
  bucket_id = 'profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists ironx_profile_avatar_owner_insert on storage.objects;
create policy ironx_profile_avatar_owner_insert on storage.objects
for insert to authenticated with check (
  bucket_id = 'profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists ironx_profile_avatar_owner_update on storage.objects;
create policy ironx_profile_avatar_owner_update on storage.objects
for update to authenticated using (
  bucket_id = 'profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
) with check (
  bucket_id = 'profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists ironx_profile_avatar_owner_delete on storage.objects;
create policy ironx_profile_avatar_owner_delete on storage.objects
for delete to authenticated using (
  bucket_id = 'profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
