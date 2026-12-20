import { timingSafeEqual } from "node:crypto";
import { destroyEntries } from "./claims";
import type { Db } from "./db/types";
import { REMOVED_IDEA_KEPT_FOR, restoreEntry, type ListRow } from "./lists";
import { AppError, now, sha256 } from "./util";

// Looking after the site from outside its pages: the regular clearing-out
// that a schedule asks for, and putting back what someone removed, which
// whoever runs the site can do on a person's behalf.

/**
 * Whether a request carries one of the named secrets, as a bearer token.
 * A secret that isn't set opens nothing.
 */
export function holdsSecret(req: Request, names: string[]): boolean {
  const given = req.headers.get("authorization") ?? "";
  if (!given.startsWith("Bearer ")) return false;
  // Digests are compared, so the comparison takes the same time whatever was sent.
  const token = Buffer.from(sha256(given.slice("Bearer ".length)));
  return names.some((name) => {
    const secret = process.env[name];
    return Boolean(secret) && timingSafeEqual(Buffer.from(sha256(secret!)), token);
  });
}

/**
 * Deletes the removed ideas that have been kept their time. One that someone
 * other than its author is still getting is left for them. Running this
 * twice, or missing a run, does no harm.
 */
export async function clearOut(db: Db, at = now()): Promise<{ ideas: number }> {
  return db.transaction().execute(async (trx) => {
    const due = await trx
      .selectFrom("entries")
      .select(["id", "added_by"])
      .where("suggestion", "=", 1)
      .where("removed_at", "is not", null)
      .where("removed_at", "<", at - REMOVED_IDEA_KEPT_FOR)
      .execute();
    const going: string[] = [];
    for (const idea of due) {
      const stillGot = await trx.selectFrom("claims").select("user_id").where("entry_id", "=", idea.id).where("user_id", "!=", idea.added_by).executeTakeFirst();
      if (!stillGot) going.push(idea.id);
    }
    await destroyEntries(trx, going);
    return { ideas: going.length };
  });
}

/** The kinds of thing that can be put back for someone. */
export const RESTORABLE = ["gifts", "giftSuggestions"] as const;
export type Restorable = (typeof RESTORABLE)[number];

export interface Restored {
  entity: Restorable;
  user: { id: string; name: string };
  restored: { id: string; title: string; list: string }[];
  /** What could not be put back, and why. */
  skipped: { id: string; title: string; list: string; why: string }[];
}

/**
 * Puts back everything of one kind that a person has removed and that is
 * still kept: the gifts taken off the lists they wrote, or the ideas they
 * took off other people's. The person is named by id or by email address.
 */
export async function restoreRemoved(db: Db, rawEntity: unknown, rawUser: unknown): Promise<Restored> {
  const entity = RESTORABLE.find((kind) => kind === rawEntity);
  if (!entity) throw new AppError(400, `"entity" must be one of: ${RESTORABLE.join(", ")}.`);
  const named = typeof rawUser === "string" ? rawUser.trim() : "";
  if (!named) throw new AppError(400, `"user" must be someone’s id or email address.`);
  const found = named.includes("@")
    ? await db.selectFrom("users").select(["id", "name"]).where("email", "=", named.toLowerCase()).executeTakeFirst()
    : await db.selectFrom("users").select(["id", "name"]).where("id", "=", named).executeTakeFirst();
  if (!found) throw new AppError(404, "There’s no one with that id or email address.");
  const user = { id: found.id, name: found.name };

  const removed = await db
    .selectFrom("entries")
    .innerJoin("lists", "lists.id", "entries.list_id")
    .select(["entries.id", "entries.title", "entries.list_id", "lists.slug"])
    .where("entries.removed_at", "is not", null)
    .where("entries.kind", "=", "gift")
    .where("entries.suggestion", "=", entity === "gifts" ? 0 : 1)
    .where(entity === "gifts" ? "lists.author_id" : "entries.added_by", "=", user.id)
    // In the order they stood in, so that each finds its old place in turn.
    .orderBy("entries.list_id")
    .orderBy("entries.position")
    .execute();

  const result: Restored = { entity, user, restored: [], skipped: [] };
  const lists = new Map<string, ListRow>();
  for (const entry of removed) {
    const told = { id: entry.id, title: entry.title, list: entry.slug };
    try {
      if (entity === "gifts") {
        // Back where it was on its list, by the same road as the author's own "Put back".
        if (!lists.has(entry.list_id)) lists.set(entry.list_id, await db.selectFrom("lists").selectAll().where("id", "=", entry.list_id).executeTakeFirstOrThrow());
        await restoreEntry(db, lists.get(entry.list_id)!, user.id, entry.id);
      } else {
        // An idea keeps its place among its author's ideas, so it only needs to stop being removed.
        await db.updateTable("entries").set({ removed_at: null }).where("id", "=", entry.id).execute();
        await db.updateTable("lists").set({ updated_at: now() }).where("id", "=", entry.list_id).execute();
      }
      result.restored.push(told);
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      result.skipped.push({ ...told, why: e.message });
    }
  }
  return result;
}
