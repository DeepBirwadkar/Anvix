create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  provider text,
  provider_customer_id text,
  provider_subscription_id text,
  plan_key text,
  status text,
  current_period_end timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table billing_events (
  id uuid primary key default gen_random_uuid(),
  provider_event_id text unique,
  event_type text,
  status text,
  received_at timestamptz default now(),
  processed_at timestamptz,
  error_message text
);
