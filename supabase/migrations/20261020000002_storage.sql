-- Private bucket for PDF statements. Files are stored as
-- "<your user id>/<file name>.pdf", and these policies only allow
-- access to files inside your own folder. The app views them through
-- short-lived signed URLs; the bucket is never public.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('statements', 'statements', false, 20971520, array['application/pdf'])
on conflict (id) do nothing;

create policy "statements: read own" on storage.objects
  for select to authenticated
  using (bucket_id = 'statements' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "statements: upload own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'statements' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "statements: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'statements' and (storage.foldername(name))[1] = (select auth.uid())::text);
