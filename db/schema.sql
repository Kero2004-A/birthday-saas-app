-- The app creates these tables by itself the first time it runs, so you normally don't need this file.
-- It is here for reference, or if you prefer to create the tables by hand (Neon: SQL Editor -> paste -> Run).

create table if not exists birthdays (
  id         text primary key check (id ~ '^[0-9A-Za-z]{6,32}$'),
  data       jsonb not null,
  created_at timestamptz not null default now()
);

-- Photos and music uploaded from the admin form (see lib/uploads.ts).
create table if not exists uploads (
  name         text primary key,
  content_type text not null,
  data         bytea not null,
  created_at   timestamptz not null default now()
);
