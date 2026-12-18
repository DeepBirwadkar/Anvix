-- Migration 008: Complete AI Usage Tracking and Enhanced Subscription Schemas

-- Enhance documents table with type, size, status, and metadata
alter table documents add column if not exists file_type text default 'pdf';
alter table documents add column if not exists file_size_kb numeric default 0;
alter table documents add column if not exists status text default 'ready';
alter table documents add column if not exists summary_json jsonb default '{}'::jsonb;
alter table documents add column if not exists topics_json jsonb default '[]'::jsonb;

-- Enhance subscriptions table to support full Stripe sync
alter table subscriptions add column if not exists stripe_customer_id text;
alter table subscriptions add column if not exists stripe_subscription_id text;
alter table subscriptions add column if not exists stripe_price_id text;
alter table subscriptions add column if not exists plan text default 'free';
alter table subscriptions add column if not exists cancel_at_period_end boolean default false;
alter table subscriptions add column if not exists current_period_start timestamptz default now();

-- Usage tracking per AI operation
create table if not exists ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  feature text not null, -- 'chat', 'summary', 'questions', 'youtube', 'ocr', 'rag', 'evaluate'
  provider text not null, -- 'groq', 'grok', 'openai'
  model text,
  request_id text,
  credits_used int default 1,
  input_tokens int default 0,
  output_tokens int default 0,
  estimated_cost numeric default 0,
  created_at timestamptz default now()
);

-- Aggregated usage periods (monthly/billing cycle rollups)
create table if not exists usage_periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  period_start timestamptz default now(),
  period_end timestamptz,
  ai_credits_used int default 0,
  ai_requests int default 0,
  file_uploads int default 0,
  storage_bytes bigint default 0,
  ocr_requests int default 0,
  youtube_requests int default 0,
  document_analyses int default 0,
  question_generations int default 0,
  updated_at timestamptz default now()
);

-- Row Level Security
alter table ai_usage enable row level security;
alter table usage_periods enable row level security;

create policy "Users can view own AI usage"
  on ai_usage for select
  using (auth.uid() = user_id);

create policy "Users can view own usage periods"
  on usage_periods for select
  using (auth.uid() = user_id);
