create table users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  name text,
  role text check (role in ('student','educator')) default 'student',
  created_at timestamptz default now()
);
