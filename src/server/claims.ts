import type { Relation } from "@/lib/types";
import { relationTo } from "./access";
import { isUniqueViolation } from "./db";
import type { Db, EntriesTable, ListsTable, Trx } from "./db/types";
import { AppError, newId, now } from "./util";

// Saying you are getting something. It is not a lock: any number of people
// can be getting the same gift, and it is left to them to sort out between
// themselves. The code keeps the older word "claim" for one person's row.

const GONE = "That’s no longer on the list.";

/** How long someone has to think better of it before what they did is put on record. */
export const SECOND_THOUGHTS = 20_000;

/**
 * The entry, for someone allowed to know who is getting what on its list.
 * For anyone else it answers exactly like an entry that doesn't exist, so
 * nobody can find hidden ideas by guessing ids.
 */
export async function entryForGiver(db: Db | Trx, entryId: string, userId: string): Promise<{ entry: EntriesTable; list: ListsTable; relation: Relation }> {
  const entry = await db.selectFrom("entries").selectAll().where("id", "=", entryId).executeTakeFirst();
  if (!entry) throw new AppError(404, GONE);
  const list = await db.selectFrom("lists").selectAll().where("id", "=", entry.list_id).executeTakeFirstOrThrow();
  const relation = await relationTo(db, list, userId);
  // Refused before anything about the entry is looked at, so the answer says nothing about it.
  if (relation.role === "recipient") throw new AppError(403, "That isn’t something you can do on your own list.");
  if (!relation.seesClaims) throw new AppError(404, GONE);
  return { entry, list, relation };
}

/** Removes entries for good, along with everything that hangs off them. */
export async function destroyEntries(trx: Db | Trx, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  // Spelled out so it also holds on databases that don't enforce foreign keys.
  await trx.deleteFrom("messages").where("entry_id", "in", ids).execute();
  await trx.deleteFrom("claims").where("entry_id", "in", ids).execute();
  await trx.deleteFrom("entries").where("id", "in", ids).execute();
}

export async function claimEntry(db: Db, entryId: string, userId: string): Promise<void> {
  const { entry, relation } = await entryForGiver(db, entryId, userId);
  if (!relation.canClaim) throw new AppError(404, GONE);
  if (entry.removed_at != null) throw new AppError(409, GONE);
  if (entry.kind !== "gift") throw new AppError(400, "Only gifts can be picked out.");
  try {
    // Together or not at all: a name beside the gift with no line in its
    // chat would leave the others reading a different story.
    await db.transaction().execute(async (trx) => {
      await trx.insertInto("claims").values({ entry_id: entryId, user_id: userId, created_at: now(), seen_content_at: entry.content_at }).execute();
      await announce(trx, entryId, userId, "getting");
    });
  } catch (e) {
    // Already down as getting it: pressing twice changes nothing.
    if (isUniqueViolation(e)) return;
    throw e;
  }
}

/**
 * Writes the line in the gift's secret chat that says someone has started, or
 * stopped, getting it.
 *
 * Unless they are undoing what they did a moment ago. A press of the wrong
 * button, put right within a few seconds, should not leave "is getting this"
 * and "has decided not to" behind it for everyone to read. So the earlier
 * line is taken out instead, and it is as if neither happened.
 */
async function announce(db: Db | Trx, entryId: string, userId: string, kind: "getting" | "not_getting"): Promise<void> {
  const at = now();
  const mine = await db
    .selectFrom("messages")
    .select(["id", "kind", "created_at"])
    .where("entry_id", "=", entryId)
    .where("user_id", "=", userId)
    .where("kind", "in", ["getting", "not_getting"])
    .execute();
  const last = mine.reduce<(typeof mine)[number] | undefined>((latest, m) => (!latest || m.created_at >= latest.created_at ? m : latest), undefined);
  if (last && last.kind !== kind && last.created_at > at - SECOND_THOUGHTS) {
    await db.deleteFrom("messages").where("id", "=", last.id).execute();
    return;
  }
  await db.insertInto("messages").values({ id: newId(), entry_id: entryId, user_id: userId, kind, body: "", created_at: at }).execute();
}

export async function unclaimEntry(db: Db, entryId: string, userId: string): Promise<void> {
  const { entry } = await entryForGiver(db, entryId, userId);
  await db.transaction().execute(async (trx) => {
    const result = await trx.deleteFrom("claims").where("entry_id", "=", entryId).where("user_id", "=", userId).executeTakeFirst();
    if (Number(result.numDeletedRows) === 0) throw new AppError(409, "You weren’t down as getting that.");
    await announce(trx, entryId, userId, "not_getting");
    // A removed gift from the list itself is kept so its author can put it
    // back. A removed idea has no such place to wait in; it was only being
    // kept for the people getting it, and goes with the last of them.
    // Whoever added the idea doesn't count: taking it off took them off it.
    if (entry.removed_at != null && entry.suggestion) {
      const left = await trx.selectFrom("claims").select("user_id").where("entry_id", "=", entryId).where("user_id", "!=", entry.added_by).executeTakeFirst();
      if (!left) await destroyEntries(trx, [entryId]);
    }
  });
}

/** Records that this person has seen the entry as it now reads. */
export async function acknowledgeChange(db: Db, entryId: string, userId: string): Promise<void> {
  const { entry } = await entryForGiver(db, entryId, userId);
  await db.updateTable("claims").set({ seen_content_at: entry.content_at }).where("entry_id", "=", entryId).where("user_id", "=", userId).execute();
}
