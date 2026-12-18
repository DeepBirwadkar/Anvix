create table scenarios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  topic_id uuid references topics(id),
  score int,
  feedback text,
  completed_at timestamptz
);

create table answer_evaluations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  question text,
  student_answer text,
  logic_score int,
  missing_concepts jsonb,
  created_at timestamptz default now()
);
