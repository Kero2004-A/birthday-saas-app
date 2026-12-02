-- The app creates this table by itself the first time it runs, so you normally don't need this file.
-- It is here for reference, or if you prefer to create the table by hand (Neon: SQL Editor -> paste -> Run).

create table if not exists birthdays (
  id         text primary key check (id ~ '^[0-9A-Za-z]{6,32}$'),
  data       jsonb not null,
  created_at timestamptz not null default now()
);
