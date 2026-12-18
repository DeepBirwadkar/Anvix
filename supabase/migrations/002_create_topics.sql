create table topics (
  id uuid primary key default gen_random_uuid(),
  subject text not null,
  name text not null,
  description text,
  difficulty int check (difficulty between 1 and 5)
);
