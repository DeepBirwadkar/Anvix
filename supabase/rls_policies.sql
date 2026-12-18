-- Row-Level Security: users can only access their own data
alter table users enable row level security;
alter table topics enable row level security;
alter table user_memory enable row level security;
alter table documents enable row level security;
alter table document_chunks enable row level security;
alter table ocr_notes enable row level security;
alter table scenarios enable row level security;
alter table answer_evaluations enable row level security;
alter table subscriptions enable row level security;
alter table billing_events enable row level security;

create policy "Users can view own profile" on users for select using (auth.uid() = id);
create policy "Users can update own profile" on users for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "Authenticated users can read topics" on topics for select to authenticated using (true);
create policy "own memory" on user_memory for all using (auth.uid() = user_id);
create policy "own documents" on documents for all using (auth.uid() = user_id);
create policy "Users can access own document chunks" on document_chunks for select using (
  exists (select 1 from documents d where d.id = document_chunks.document_id and d.user_id = auth.uid())
);
create policy "own notes" on ocr_notes for all using (auth.uid() = user_id);
create policy "own scenarios" on scenarios for all using (auth.uid() = user_id);
create policy "own evaluations" on answer_evaluations for all using (auth.uid() = user_id);
-- Subscriptions and billing_events are read-only for users (managed by service_role only)
create policy "Users can view own subscription" on subscriptions for select using (auth.uid() = user_id);
