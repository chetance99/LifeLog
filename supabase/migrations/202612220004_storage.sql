-- Private storage buckets and owner-folder policies.
-- Objects are uploaded under "<auth.uid()>/<random-id>/<filename>".
-- No anonymous or public read access exists for either bucket.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'lifelog-media',
    'lifelog-media',
    false,
    20971520,
    array[
      'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
      'application/pdf', 'text/plain',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ]
  ),
  (
    'lifelog-avatars',
    'lifelog-avatars',
    false,
    2097152,
    array['image/jpeg', 'image/png', 'image/webp']
  )
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "lifelog_media_select_own" on storage.objects;
drop policy if exists "lifelog_media_insert_own" on storage.objects;
drop policy if exists "lifelog_media_update_own" on storage.objects;
drop policy if exists "lifelog_media_delete_own" on storage.objects;
drop policy if exists "lifelog_avatars_select_own" on storage.objects;
drop policy if exists "lifelog_avatars_insert_own" on storage.objects;
drop policy if exists "lifelog_avatars_update_own" on storage.objects;
drop policy if exists "lifelog_avatars_delete_own" on storage.objects;

create policy "lifelog_media_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'lifelog-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "lifelog_media_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'lifelog-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "lifelog_media_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'lifelog-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'lifelog-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "lifelog_media_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'lifelog-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "lifelog_avatars_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'lifelog-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "lifelog_avatars_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'lifelog-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "lifelog_avatars_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'lifelog-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'lifelog-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "lifelog_avatars_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'lifelog-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
