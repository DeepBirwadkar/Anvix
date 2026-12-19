-- Migration 015: Dual-AI Usage Telemetry & Cache Observability (Additive & Non-Destructive)
-- Preserves all existing ai_usage records, columns, and Row Level Security policies.

alter table ai_usage add column if not exists task_type text;
alter table ai_usage add column if not exists request_status text default 'success';
alter table ai_usage add column if not exists cache_hit boolean default false;
alter table ai_usage add column if not exists fallback_used boolean default false;
alter table ai_usage add column if not exists latency_ms int default 0;

-- Ensure RLS remains enabled on ai_usage
alter table ai_usage enable row level security;

-- Performance indexes for per-user & per-provider telemetry and quota tracking
create index if not exists idx_ai_usage_user_created_at
  on ai_usage (user_id, created_at desc);

create index if not exists idx_ai_usage_provider_created_at
  on ai_usage (provider, created_at desc);
