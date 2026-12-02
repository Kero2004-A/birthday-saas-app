/**
 * Server-only. Saves a birthday page in Postgres and reads it back by its short id.
 *
 * The row holds the same compact JSON the old `?z=` link used (see toCompactJson in share.ts),
 * and it goes through decodeShare() both when saving and when loading, so the same cleaning
 * and limits apply however the data arrives.
 */
import { randomInt } from "node:crypto";
import { decodeShare, paramsFromCompactJson, toCompactJson, type ShareData } from "./share";
import { db, ensureSchema } from "./db";

const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const ID_LENGTH = 8; // 62^8 is about 2 x 10^14 combinations, so ids can't be guessed.
export const ID_PATTERN = /^[0-9A-Za-z]{6,32}$/;

function newId(): string {
  let id = "";
  for (let i = 0; i < ID_LENGTH; i++) id += ALPHABET[randomInt(ALPHABET.length)];
  return id;
}

/** Cleans untrusted JSON (the compact form) into ShareData, or null if it isn't usable. */
export function parseShareBody(text: string): ShareData | null {
  const p = paramsFromCompactJson(text);
  return p ? decodeShare(p) : null;
}

export async function saveShare(data: ShareData): Promise<string> {
  await ensureSchema();
  const row = toCompactJson(data); // a JSON string, stored as jsonb
  for (let attempt = 0; attempt < 5; attempt++) {
    const id = newId();
    // "on conflict do nothing" = the id was already taken: no row is added, so we try another id.
    const res = await db().query("insert into birthdays (id, data) values ($1, $2::jsonb) on conflict (id) do nothing", [id, row]);
    if (res.rowCount === 1) return id;
  }
  throw new Error("Could not find a free id.");
}

/** null = no such page (or the id is malformed). Throws if the database itself fails. */
export async function loadShare(id: string): Promise<ShareData | null> {
  if (!ID_PATTERN.test(id)) return null;
  await ensureSchema();
  const res = await db().query("select data from birthdays where id = $1", [id]);
  if (res.rows.length === 0) return null;
  return parseShareBody(JSON.stringify(res.rows[0].data));
}
