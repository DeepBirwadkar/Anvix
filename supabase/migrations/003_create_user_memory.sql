create table user_memory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  topic_id uuid references topics(id) on delete cascade,
  retention_score int check (retention_score between 0 and 100),
  last_seen timestamptz,
  next_review_due timestamptz,
  review_count int default 0
);
