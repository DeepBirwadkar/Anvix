create table ocr_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  raw_ocr text,
  structured_guide text,
  created_at timestamptz default now()
);
