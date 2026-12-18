-- Migration 013: YouPI-PG Subscription and Payment Records with Strict RLS

-- 1. Enhance subscriptions table with interval, duration, and provider metadata
alter table subscriptions add column if not exists interval text default 'month';
alter table subscriptions add column if not exists duration_days int default 30;
alter table subscriptions add column if not exists auto_renew boolean default false;
alter table subscriptions add column if not exists latest_order_id text;
alter table subscriptions add column if not exists latest_payment_id text;
alter table subscriptions add column if not exists provider text default 'youpi';
alter table subscriptions add column if not exists amount_paid numeric(10,2) default 0;
alter table subscriptions add column if not exists currency text default 'INR';

-- 2. Create payment_transactions table for auditable payment and verification history
create table if not exists payment_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  order_id text not null unique,
  gateway_payment_id text unique,
  plan_key text not null,
  interval text not null default 'month',
  duration_days int not null default 30,
  amount numeric(10,2) not null,
  currency text not null default 'INR',
  status text not null default 'INITIATED', -- INITIATED, ACTIVE, PROCESSING, COMPLETED, FAILED, EXPIRED
  verification_status text not null default 'UNVERIFIED', -- UNVERIFIED, VERIFIED, REJECTED
  verified_at timestamptz,
  bank_ref text, -- UPI UTR / Bank Reference Number
  checkout_url text,
  provider text not null default 'youpi',
  raw_metadata jsonb default '{}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Indexes for fast query lookup and reconciliation
create index if not exists idx_payment_transactions_user_id on payment_transactions(user_id);
create index if not exists idx_payment_transactions_order_id on payment_transactions(order_id);
create index if not exists idx_payment_transactions_gateway_payment_id on payment_transactions(gateway_payment_id);
create index if not exists idx_payment_transactions_status on payment_transactions(status);
create index if not exists idx_subscriptions_user_status on subscriptions(user_id, status);

-- 3. Row Level Security Configuration
alter table subscriptions enable row level security;
alter table payment_transactions enable row level security;

-- Drop permissive legacy policies if any
drop policy if exists "own subscription" on subscriptions;
drop policy if exists "Users can view own subscription" on subscriptions;
drop policy if exists "Users can modify own subscription" on subscriptions;
drop policy if exists "Users can view own payment transactions" on payment_transactions;

-- Strict SELECT policies: Authenticated users can view ONLY their own data
create policy "Users can view own subscription"
  on subscriptions for select
  using (auth.uid() = user_id);

create policy "Users can view own payment transactions"
  on payment_transactions for select
  using (auth.uid() = user_id);

-- Explicitly: NO INSERT/UPDATE/DELETE policies for public/authenticated roles!
-- Only the backend service-role key (trusted server) can mutate subscription or payment records,
-- preventing users from forging prices, subscription status, or verification states.
