-- Migration 012: Supabase Storage and Documents Policies
-- Sets up bucket partition security and document row level security

-- 1. Ensure private 'documents' storage bucket exists
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'documents',
  'documents',
  false,
  52428800, -- 50 MB limit
  null       -- all supported extensions handled by backend
)
on conflict (id) do update set
  public = false,
  file_size_limit = 52428800;

-- 2. Storage Policies for 'documents' bucket
-- Path structure: {user_id}/{doc_id}/{filename} or chat/{user_id}/{session_id}.json or ocr/{user_id}/...

-- Allow authenticated users to upload to their own user_id directory
create policy "Authenticated users can upload own documents"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'documents' and
    (
      (storage.foldername(name))[1] = auth.uid()::text or
      (storage.foldername(name))[2] = auth.uid()::text
    )
  );

-- Allow authenticated users to view/download their own documents
create policy "Authenticated users can select own documents"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'documents' and
    (
      (storage.foldername(name))[1] = auth.uid()::text or
      (storage.foldername(name))[2] = auth.uid()::text
    )
  );

-- Allow authenticated users to delete their own documents
create policy "Authenticated users can delete own documents"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'documents' and
    (
      (storage.foldername(name))[1] = auth.uid()::text or
      (storage.foldername(name))[2] = auth.uid()::text
    )
  );

-- 3. Additional Document metadata policies
alter table documents enable row level security;

create policy "Users can view own documents metadata"
  on documents for select
  using (auth.uid() = user_id);

create policy "Users can insert own documents metadata"
  on documents for insert
  with check (auth.uid() = user_id);

create policy "Users can update own documents metadata"
  on documents for update
  using (auth.uid() = user_id);

create policy "Users can delete own documents metadata"
  on documents for delete
  using (auth.uid() = user_id);
