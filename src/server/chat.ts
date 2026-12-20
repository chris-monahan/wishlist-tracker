import type { ChatMessage, ChatSummary } from "@/lib/types";
import { seesRemoved } from "./access";
import { entryForGiver } from "./claims";
import { isUniqueViolation } from "./db";
import type { Db } from "./db/types";
import { AppError, newId, now } from "./util";

// The secret chat: a short run of remarks on each gift, between the people
// who might give it. It follows the same rule as who is getting what: the
// person a list is for is never sent any of it.

const MAX_LENGTH = 1000;

const GONE = "That’s no longer on the list.";

/**
 * The gift, for someone who may read and write its chat. A gift taken off
 * its list keeps its chat only for those the list still shows it to: the
 * people getting it. To everyone else it answers as if it were not there,
 * until it is put back.
 */
async function giftForGiver(db: Db, entryId: string, userId: string) {
  const found = await entryForGiver(db, entryId, userId);
  if (found.entry.kind !== "gift") throw new AppError(404, GONE);
  if (found.entry.removed_at != null) {
    const getting = await db.selectFrom("claims").select("user_id").where("entry_id", "=", entryId).where("user_id", "=", userId).executeTakeFirst();
    if (!seesRemoved(found.entry, found.relation, userId, Boolean(getting))) throw new AppError(404, GONE);
  }
  return found;
}

export async function messagesFor(db: Db, entryId: string, userId: string): Promise<ChatMessage[]> {
  await giftForGiver(db, entryId, userId);
  const rows = await db
    .selectFrom("messages")
    .innerJoin("users", "users.id", "messages.user_id")
    .select(["messages.id", "messages.kind", "messages.body", "messages.created_at", "messages.user_id", "users.name"])
    .where("messages.entry_id", "=", entryId)
    .orderBy("messages.created_at")
    .execute();
  return rows.map((m) => ({ id: m.id, kind: m.kind, by: { id: m.user_id, name: m.name }, mine: m.user_id === userId, body: m.body, at: m.created_at }));
}

export async function say(db: Db, entryId: string, userId: string, raw: unknown): Promise<void> {
  await giftForGiver(db, entryId, userId);
  const body = typeof raw === "string" ? raw.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim() : "";
  if (!body) throw new AppError(400, "There’s nothing to send.");
  if (body.length > MAX_LENGTH) throw new AppError(400, "That’s too long to send. Try something shorter.");
  await db.insertInto("messages").values({ id: newId(), entry_id: entryId, user_id: userId, kind: "said", body, created_at: now() }).execute();
}

/**
 * Takes back something you typed. The lines the app writes when someone
 * starts or stops getting a gift can't be taken back: the others need them.
 */
export async function unsay(db: Db, messageId: string, userId: string): Promise<void> {
  const message = await db.selectFrom("messages").selectAll().where("id", "=", messageId).executeTakeFirst();
  if (!message || message.user_id !== userId || message.kind !== "said") throw new AppError(404, "That isn’t there to delete.");
  await giftForGiver(db, message.entry_id, userId);
  await db.deleteFrom("messages").where("id", "=", messageId).execute();
}

/**
 * For each entry that has a chat, how much has been typed and when anyone
 * else last typed something. The lines about who is getting it don't count
 * as news: the names beside the gift already show that.
 */
export async function chatSummaries(db: Db, entryIds: string[], viewerId: string): Promise<Map<string, ChatSummary>> {
  const summaries = new Map<string, ChatSummary>();
  if (entryIds.length === 0) return summaries;
  const rows = await db.selectFrom("messages").select(["entry_id", "kind", "user_id", "created_at"]).where("entry_id", "in", entryIds).execute();
  for (const row of rows) {
    const summary = summaries.get(row.entry_id) ?? { said: 0, newest: 0 };
    if (row.kind !== "said") continue;
    summary.said += 1;
    if (row.user_id !== viewerId) summary.newest = Math.max(summary.newest, row.created_at);
    summaries.set(row.entry_id, summary);
  }
  return summaries;
}

export async function lastVisit(db: Db, listId: string, userId: string): Promise<number> {
  const row = await db.selectFrom("list_visits").select("seen_at").where("list_id", "=", listId).where("user_id", "=", userId).executeTakeFirst();
  return row?.seen_at ?? 0;
}

/** Notes that this person is looking at this list now. */
export async function recordVisit(db: Db, listId: string, userId: string): Promise<void> {
  const at = now();
  const updated = await db.updateTable("list_visits").set({ seen_at: at }).where("list_id", "=", listId).where("user_id", "=", userId).executeTakeFirst();
  if (Number(updated.numUpdatedRows) > 0) return;
  try {
    await db.insertInto("list_visits").values({ list_id: listId, user_id: userId, seen_at: at }).execute();
  } catch (e) {
    // Two requests from the same person arrived together; either is as good as the other.
    if (!isUniqueViolation(e)) throw e;
  }
}
