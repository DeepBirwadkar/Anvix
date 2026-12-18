create table if not exists whiteboard_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  title text not null default 'Untitled Whiteboard',
  canvas_data text not null,
  thumbnail_url text,
  topic text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table whiteboard_sessions enable row level security;

create policy "Users can view own whiteboards"
  on whiteboard_sessions for select
  using (auth.uid() = user_id);

create policy "Users can insert own whiteboards"
  on whiteboard_sessions for insert
  with check (auth.uid() = user_id);

create policy "Users can update own whiteboards"
  on whiteboard_sessions for update
  using (auth.uid() = user_id);

create policy "Users can delete own whiteboards"
  on whiteboard_sessions for delete
  using (auth.uid() = user_id);
