import type { Db } from "./db/types";
import { AppError, newId, now } from "./util";

// Pictures are shrunk in the browser before they arrive, and kept in the
// database, so the app needs no separate file storage.

const MAX_BYTES = 1_500_000;

function sniff(bytes: Uint8Array): string | null {
  const b = bytes;
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

/** Stores a picture and returns the address it can be shown from. */
export async function saveImage(db: Db, ownerId: string, bytes: Uint8Array): Promise<string> {
  if (bytes.byteLength > MAX_BYTES) throw new AppError(413, "That picture is too large.");
  const mime = sniff(bytes);
  if (!mime) throw new AppError(400, "That doesn’t look like a picture.");
  const id = newId();
  // A Buffer, because the MySQL driver does not know what to do with a plain byte array.
  await db.insertInto("images").values({ id, mime, bytes: Buffer.from(bytes), owner_id: ownerId, created_at: now() }).execute();
  return `/img/${id}`;
}

/** Several pictures in one go, by id. Any that aren't there are simply absent. */
export async function loadImages(db: Db, ids: string[]): Promise<Map<string, { mime: string; bytes: Uint8Array }>> {
  if (ids.length === 0) return new Map();
  const rows = await db.selectFrom("images").select(["id", "mime", "bytes"]).where("id", "in", ids).execute();
  return new Map(rows.map((r) => [r.id, { mime: r.mime, bytes: r.bytes }]));
}

export async function loadImage(db: Db, id: string): Promise<{ mime: string; bytes: Uint8Array } | null> {
  const row = await db.selectFrom("images").select(["mime", "bytes"]).where("id", "=", id).executeTakeFirst();
  return row ?? null;
}
