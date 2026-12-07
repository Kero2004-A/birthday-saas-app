import { randomUUID } from "node:crypto";
import { keyAllowed } from "@/lib/adminAuth";
import { db, ensureSchema } from "@/lib/db";
import { KINDS, MAX_FILE_BYTES, MB, uploadsEnabled } from "@/lib/uploads";

export const runtime = "nodejs";

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  if (!uploadsEnabled()) return json({ error: "uploads_disabled" }, 501);
  if (!keyAllowed(req)) return json({ error: "admin_key_required" }, 401);

  // Refuse huge bodies before reading them (the extra 512 KB covers the form's own framing).
  if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE_BYTES + 512 * 1024) {
    return json({ error: "too_large", maxMb: MAX_FILE_BYTES / MB }, 413);
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ error: "bad_request" }, 400);
  }

  const kind = form.get("kind");
  const file = form.get("file");
  if ((kind !== "audio" && kind !== "image") || !(file instanceof File)) return json({ error: "bad_request" }, 400);

  const rule = KINDS[kind];
  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  if (!Object.hasOwn(rule.types, ext)) return json({ error: "bad_type", allowed: Object.keys(rule.types) }, 415);
  if (file.size === 0 || file.size > rule.max) return json({ error: "too_large", maxMb: rule.max / MB }, 413);

  const name = `${randomUUID()}.${ext}`;
  const bytes = Buffer.from(await file.arrayBuffer());

  try {
    await ensureSchema();
    await db().query("insert into uploads (name, content_type, data) values ($1, $2, $3)", [
      name,
      rule.types[ext],
      bytes,
    ]);
  } catch (err) {
    console.error("Upload failed:", err instanceof Error ? err.message : err);
    return json({ error: "upload_failed" }, 500);
  }

  return json({ url: `/api/files/${name}` });
}
