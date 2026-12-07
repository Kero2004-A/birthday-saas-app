import { db, dbConfigured, ensureSchema } from "@/lib/db";
import { FILE_NAME } from "@/lib/uploads";

export const runtime = "nodejs";

/**
 * Serves a file saved by /api/upload from the database. Supports byte ranges, which iPhones
 * need before they will play audio, and lets the player seek.
 */
export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!FILE_NAME.test(name) || !dbConfigured()) return new Response("Not found", { status: 404 });

  let size: number;
  let contentType: string;
  try {
    await ensureSchema();
    const meta = await db().query<{ content_type: string; size: number }>(
      "select content_type, octet_length(data) as size from uploads where name = $1",
      [name],
    );
    if (meta.rows.length === 0) return new Response("Not found", { status: 404 });
    size = Number(meta.rows[0].size);
    contentType = meta.rows[0].content_type;
  } catch (err) {
    console.error("File lookup failed:", err instanceof Error ? err.message : err);
    return new Response("Server error", { status: 500 });
  }

  let start = 0;
  let end = size - 1;
  let status = 200;

  const range = req.headers.get("range");
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    const bad = () => new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    if (!m || (m[1] === "" && m[2] === "")) return bad();
    if (m[1] === "") {
      start = Math.max(0, size - Number(m[2])); // "last N bytes"
    } else {
      start = Number(m[1]);
      if (m[2] !== "") end = Math.min(Number(m[2]), size - 1);
    }
    if (start > end || start >= size) return bad();
    status = 206;
  }

  let bytes: Buffer;
  try {
    // substring() on bytea is 1-based.
    const part = await db().query<{ chunk: Buffer }>(
      "select substring(data from $2::int for $3::int) as chunk from uploads where name = $1",
      [name, start + 1, end - start + 1],
    );
    if (part.rows.length === 0) return new Response("Not found", { status: 404 });
    bytes = part.rows[0].chunk;
  } catch (err) {
    console.error("File read failed:", err instanceof Error ? err.message : err);
    return new Response("Server error", { status: 500 });
  }

  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Content-Length": String(bytes.length),
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  };
  if (status === 206) headers["Content-Range"] = `bytes ${start}-${end}/${size}`;

  return new Response(new Uint8Array(bytes), { status, headers });
}
