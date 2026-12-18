-- Migration 011: Conversations and Chat Messages for AI Chat persistence
-- Enables multi-session chat persistence, message grounding, and strict user-level RLS.

create table if not exists conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade not null,
  title text not null default 'New Conversation',
  mode text default 'study',
  provider text default 'auto',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references conversations(id) on delete cascade not null,
  user_id uuid references users(id) on delete cascade not null,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  citations jsonb default '[]'::jsonb,
  provider text,
  created_at timestamptz default now()
);

-- Performance Indexes
create index if not exists idx_conversations_user_id on conversations(user_id);
create index if not exists idx_conversations_updated_at on conversations(updated_at desc);
create index if not exists idx_chat_messages_conv_id on chat_messages(conversation_id);
create index if not exists idx_chat_messages_user_id on chat_messages(user_id);
create index if not exists idx_chat_messages_created_at on chat_messages(created_at asc);

-- Row-Level Security
alter table conversations enable row level security;
alter table chat_messages enable row level security;

-- Conversations RLS Policies
create policy "Users can view own conversations"
  on conversations for select
  using (auth.uid() = user_id);

create policy "Users can insert own conversations"
  on conversations for insert
  with check (auth.uid() = user_id);

create policy "Users can update own conversations"
  on conversations for update
  using (auth.uid() = user_id);

create policy "Users can delete own conversations"
  on conversations for delete
  using (auth.uid() = user_id);

-- Chat Messages RLS Policies
create policy "Users can view own chat messages"
  on chat_messages for select
  using (auth.uid() = user_id);

create policy "Users can insert own chat messages"
  on chat_messages for insert
  with check (auth.uid() = user_id);

create policy "Users can delete own chat messages"
  on chat_messages for delete
  using (auth.uid() = user_id);
