import { timingSafeEqual } from "node:crypto";
import { destroyEntries } from "./claims";
import type { Db } from "./db/types";
import { REMOVED_IDEA_KEPT_FOR } from "./lists";
import { now, sha256 } from "./util";

// Looking after the site from outside its pages: the regular clearing-out
// that a schedule asks for.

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
