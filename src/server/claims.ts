import { relationTo } from "./access";
import { isUniqueViolation } from "./db";
import type { Db, EntriesTable, ListsTable } from "./db/types";
import { AppError, now } from "./util";

const GONE = "That’s no longer on the list.";

// An entry a viewer may not see answers exactly like one that doesn't exist,
// so nobody can find hidden ideas by guessing ids.
async function entryForClaiming(db: Db, entryId: string, userId: string): Promise<{ entry: EntriesTable; list: ListsTable }> {
  const entry = await db.selectFrom("entries").selectAll().where("id", "=", entryId).executeTakeFirst();
  if (!entry) throw new AppError(404, GONE);
  const list = await db.selectFrom("lists").selectAll().where("id", "=", entry.list_id).executeTakeFirstOrThrow();
  const relation = await relationTo(db, list, userId);
  if (relation.role === "recipient") {
    // Refused before anything about the entry is checked, so the answer says nothing about claims.
    throw new AppError(403, "You can’t claim from your own list.");
  }
  if (!relation.canClaim) throw new AppError(404, GONE);
  return { entry, list };
}

export async function claimEntry(db: Db, entryId: string, userId: string): Promise<void> {
  const { entry } = await entryForClaiming(db, entryId, userId);
  if (entry.removed_at != null) throw new AppError(409, GONE);
  if (entry.kind !== "gift") throw new AppError(400, "Only gifts can be claimed.");
  try {
    // The table allows one claim per entry, so of two people claiming at the
    // same moment exactly one insert succeeds.
    await db.insertInto("claims").values({ entry_id: entryId, user_id: userId, created_at: now(), seen_content_at: entry.content_at }).execute();
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    const winner = await db
      .selectFrom("claims")
      .innerJoin("users", "users.id", "claims.user_id")
      .select(["claims.user_id", "users.name"])
      .where("claims.entry_id", "=", entryId)
      .executeTakeFirst();
    if (winner?.user_id === userId) return;
    throw new AppError(409, `${winner?.name ?? "Someone else"} got there first.`);
  }
}

export async function unclaimEntry(db: Db, entryId: string, userId: string): Promise<void> {
  const { entry } = await entryForClaiming(db, entryId, userId);
  const result = await db.deleteFrom("claims").where("entry_id", "=", entryId).where("user_id", "=", userId).executeTakeFirst();
  if (Number(result.numDeletedRows) === 0) throw new AppError(409, "That one isn’t yours to give back.");
  // It was only being kept for this claimer.
  if (entry.removed_at != null) await db.deleteFrom("entries").where("id", "=", entryId).execute();
}

/** Records that the claimer has seen the entry as it now reads. */
export async function acknowledgeChange(db: Db, entryId: string, userId: string): Promise<void> {
  const { entry } = await entryForClaiming(db, entryId, userId);
  await db.updateTable("claims").set({ seen_content_at: entry.content_at }).where("entry_id", "=", entryId).where("user_id", "=", userId).execute();
}
