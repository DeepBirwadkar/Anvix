create table documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  filename text not null,
  subject text,
  upload_date timestamptz default now(),
  vector_namespace text
);
create extension if not exists vector;
create table document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid references documents(id) on delete cascade,
  chunk text,
  embedding vector(1536),
  page_number int
);
create index on document_chunks using hnsw (embedding vector_cosine_ops);
