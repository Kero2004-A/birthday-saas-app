/**
 * Server-only Postgres connection. Works with any Postgres: Neon, Railway, Render, Aiven,
 * a VPS, or your own computer. The one setting is DATABASE_URL, for example
 *
 *   postgresql://user:password@ep-something.eu-central-1.aws.neon.tech/neondb?sslmode=require
 *
 * The connection string is a secret. Never prefix it with NEXT_PUBLIC_ and never commit it.
 * Only the server talks to the database; the browser never gets a way in.
 */
import { Pool } from "pg";

export function dbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

// Kept on globalThis so `npm run dev` (which reloads modules) doesn't open a new pool every edit.
const g = globalThis as unknown as { __birthdayPool?: Pool; __birthdayReady?: Promise<void> };

export function db(): Pool {
  if (g.__birthdayPool) return g.__birthdayPool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("The database is not configured: set DATABASE_URL.");

  const pool = new Pool({
    connectionString,
    max: 3, // a serverless function needs very few connections
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 15_000, // room for a sleeping free database to wake up
  });
  // An idle connection can be dropped by the host. Without this handler that would crash the process.
  pool.on("error", (err: Error) => console.error("Postgres pool error:", err.message));
  g.__birthdayPool = pool;
  return pool;
}

/** Creates the tables the first time they are needed. Safe to call on every request. */
export function ensureSchema(): Promise<void> {
  const existing = g.__birthdayReady;
  if (existing) return existing;
  const ready = db()
    .query(
      `create table if not exists birthdays (
         id         text primary key check (id ~ '^[0-9A-Za-z]{6,32}$'),
         data       jsonb not null,
         created_at timestamptz not null default now()
       );
       create table if not exists uploads (
         name         text primary key,
         content_type text not null,
         data         bytea not null,
         created_at   timestamptz not null default now()
       )`,
    )
    .then(() => undefined)
    .catch((err: unknown) => {
      g.__birthdayReady = undefined; // try again next time
      throw err;
    });
  g.__birthdayReady = ready;
  return ready;
}
