/**
 * Shared settings for the optional upload API (app/api/upload and app/api/files).
 *
 * Uploaded photos and music are saved in your Postgres database (the `uploads` table) and
 * served back from /api/files/<random-id>.<ext>. No disk is needed, so this works on Vercel.
 *
 * Why the size limit is small: Vercel only lets a request or response carry about 4.5 MB, so a
 * file has to stay under that. The admin form shrinks photos in the browser before sending them;
 * music has to fit as it is (about 4 minutes of a normal MP3).
 *
 * Uploads are on when DATABASE_URL is set, and in production ADMIN_KEY must be set too, so a
 * public server can never be left open for strangers to fill the database.
 */
import { dbConfigured } from "@/lib/db";

export const MB = 1024 * 1024;

/** The most one upload request may carry. Vercel rejects bodies above ~4.5 MB. */
export const MAX_FILE_BYTES = 4 * MB;

export type UploadKind = "audio" | "image";

/** Allowed extensions and the Content-Type we serve them with (we never trust the browser's). No SVG on purpose. */
export const KINDS: Record<UploadKind, { max: number; types: Record<string, string> }> = {
  audio: {
    max: MAX_FILE_BYTES,
    types: { mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg", wav: "audio/wav" },
  },
  image: {
    max: MAX_FILE_BYTES,
    types: {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
      gif: "image/gif",
      avif: "image/avif",
    },
  },
};

export const MIME: Record<string, string> = { ...KINDS.audio.types, ...KINDS.image.types };

/** The only file names we will ever read back: a random UUID plus an allowed extension. */
export const FILE_NAME = new RegExp(
  `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(${Object.keys(MIME).join("|")})$`
);

export function uploadsEnabled(): boolean {
  if (!dbConfigured()) return false;
  if (process.env.NODE_ENV !== "production") return true;
  return Boolean(process.env.ADMIN_KEY);
}
