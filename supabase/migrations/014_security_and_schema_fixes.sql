-- Migration 014: Corrective Security, RLS & Schema Constraints
-- Fixes missing RLS on users/topics/document_chunks/billing_events,
-- adds UNIQUE(user_id) on subscriptions for ON CONFLICT upserts,
-- fixes storage.objects folder path policy, and hardens handle_new_user() trigger.

-- 1. Ensure users table supports institution and safe role normalization
alter table users add column if not exists institution text default 'MSBTE K-Scheme';

create or replace function public.handle_new_user()
returns trigger as $$
declare
  raw_role text := lower(coalesce(new.raw_user_meta_data->>'role', 'student'));
  safe_role text := case when raw_role in ('student', 'educator') then raw_role else 'student' end;
begin
  insert into public.users (id, email, name, role, institution)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    safe_role,
    coalesce(new.raw_user_meta_data->>'institution', 'MSBTE K-Scheme')
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

-- 2. Deduplicate subscriptions by user_id (keep most recently updated) and enforce UNIQUE(user_id)
delete from subscriptions s
using (
  select id,
         row_number() over (partition by user_id order by updated_at desc nulls last, id desc) as rn
  from subscriptions
) dup
where s.id = dup.id
  and dup.rn > 1;

alter table subscriptions alter column provider set default 'youpi';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'subscriptions_user_id_key' and conrelid = 'subscriptions'::regclass
  ) then
    alter table subscriptions add constraint subscriptions_user_id_key unique (user_id);
  end if;
end $$;

-- Drop any overly permissive legacy subscription policy
drop policy if exists "own subscription" on subscriptions;

-- 3. Enable RLS on previously unprotected tables
alter table users enable row level security;
alter table topics enable row level security;
alter table document_chunks enable row level security;
alter table billing_events enable row level security;

drop policy if exists "Users can view own profile" on users;
drop policy if exists "Users can update own profile" on users;
create policy "Users can view own profile"
  on users for select
  using (auth.uid() = id);
create policy "Users can update own profile"
  on users for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Authenticated users can read topics" on topics;
create policy "Authenticated users can read topics"
  on topics for select
  to authenticated
  using (true);

drop policy if exists "Users can access own document chunks" on document_chunks;
create policy "Users can access own document chunks"
  on document_chunks for select
  using (
    exists (
      select 1 from documents d
      where d.id = document_chunks.document_id
        and d.user_id = auth.uid()
    )
  );

-- billing_events has no client policies (service_role only)

-- 4. Fix storage.objects bucket policies from Migration 012 (prevent arbitrary prefix [1] bypass)
drop policy if exists "Authenticated users can upload own documents" on storage.objects;
drop policy if exists "Authenticated users can select own documents" on storage.objects;
drop policy if exists "Authenticated users can delete own documents" on storage.objects;

create policy "Authenticated users can upload own documents"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'documents' and
    (
      (storage.foldername(name))[1] = auth.uid()::text or
      ((storage.foldername(name))[1] in ('chat', 'ocr') and (storage.foldername(name))[2] = auth.uid()::text)
    )
  );

create policy "Authenticated users can select own documents"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'documents' and
    (
      (storage.foldername(name))[1] = auth.uid()::text or
      ((storage.foldername(name))[1] in ('chat', 'ocr') and (storage.foldername(name))[2] = auth.uid()::text)
    )
  );

create policy "Authenticated users can delete own documents"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'documents' and
    (
      (storage.foldername(name))[1] = auth.uid()::text or
      ((storage.foldername(name))[1] in ('chat', 'ocr') and (storage.foldername(name))[2] = auth.uid()::text)
    )
  );
