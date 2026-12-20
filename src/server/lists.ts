import { extractLinks, ID_PATTERN, slugify } from "@/lib/text";
import type { EntryDraft, EntryView, ListSummary, ListView, PaperList, Person, RemovedGift } from "@/lib/types";
import { everyoneGroupId, relationTo } from "./access";
import { chatSummaries, lastVisit } from "./chat";
import { destroyEntries } from "./claims";
import { isUniqueViolation } from "./db";
import type { Db, EntriesTable, ListsTable, Trx } from "./db/types";
import { previewsFor } from "./links";
import { AppError, newId, now } from "./util";

export type ListRow = ListsTable;

const GONE = "That list isn’t here any more.";

function cleanTitle(raw: unknown): string {
  const title = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, 200) : "";
  if (!title) throw new AppError(400, "Give the list a title.");
  return title;
}

function slugSuffix(): string {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (b) => letters[b % letters.length]).join("");
}

/**
 * Creates a list and shares it with everyone who has joined. The address is
 * fixed here and does not follow later changes to the title.
 */
export async function createList(db: Db | Trx, authorId: string, input: { title: unknown; forSelf: boolean }): Promise<ListRow> {
  const title = cleanTitle(input.title);
  const at = now();
  for (let attempt = 0; ; attempt++) {
    const row: ListRow = {
      id: newId(),
      slug: `${slugify(title) || "list"}-${slugSuffix()}`,
      title,
      author_id: authorId,
      for_self: input.forSelf ? 1 : 0,
      link_access: 1,
      created_at: at,
      updated_at: at,
    };
    try {
      await db.insertInto("lists").values(row).execute();
    } catch (e) {
      if (isUniqueViolation(e) && attempt < 5) continue;
      throw e;
    }
    const everyone = await everyoneGroupId(db);
    if (everyone) await db.insertInto("list_access").values({ list_id: row.id, grantee_type: "group", grantee_id: everyone }).execute();
    return row;
  }
}

export async function getListBySlug(db: Db | Trx, slug: string): Promise<ListRow | null> {
  return (await db.selectFrom("lists").selectAll().where("slug", "=", slug).executeTakeFirst()) ?? null;
}

const PREVIEW_LENGTH = 5;

/** Every list this person wrote or has had shared with them. */
export async function listsFor(db: Db, userId: string): Promise<ListSummary[]> {
  const rows = await db
    .selectFrom("lists")
    .innerJoin("users", "users.id", "lists.author_id")
    .select(["lists.id", "lists.slug", "lists.title", "lists.for_self", "lists.author_id", "lists.created_at", "users.name as author_name"])
    .where((eb) =>
      eb.or([
        eb("lists.author_id", "=", userId),
        eb.exists(
          eb
            .selectFrom("list_access")
            .select("list_access.list_id")
            .whereRef("list_access.list_id", "=", "lists.id")
            .where((a) =>
              a.or([
                a.and([a("list_access.grantee_type", "=", "user"), a("list_access.grantee_id", "=", userId)]),
                a.and([
                  a("list_access.grantee_type", "=", "group"),
                  a("list_access.grantee_id", "in", a.selectFrom("group_members").select("group_id").where("user_id", "=", userId)),
                ]),
              ]),
            ),
        ),
      ]),
    )
    .execute();
  if (rows.length === 0) return [];

  const gifts = await db
    .selectFrom("entries")
    .select(["list_id", "title"])
    .where("list_id", "in", rows.map((r) => r.id))
    .where("kind", "=", "gift")
    .where("suggestion", "=", 0)
    .where("removed_at", "is", null)
    .orderBy("position")
    .execute();
  const giftCount = new Map<string, number>();
  const preview = new Map<string, string[]>();
  for (const g of gifts) {
    giftCount.set(g.list_id, (giftCount.get(g.list_id) ?? 0) + 1);
    const names = preview.get(g.list_id) ?? [];
    if (g.title && names.length < PREVIEW_LENGTH) preview.set(g.list_id, [...names, g.title]);
  }

  return rows
    .map((r) => ({
      slug: r.slug,
      title: r.title,
      author: { id: r.author_id, name: r.author_name },
      forSelf: r.for_self === 1,
      mine: r.author_id === userId,
      gifts: giftCount.get(r.id) ?? 0,
      preview: preview.get(r.id) ?? [],
      created: r.created_at,
    }))
    .sort((a, b) => Number(b.mine) - Number(a.mine) || a.author.name.localeCompare(b.author.name) || a.created - b.created)
    .map(({ created: _created, ...summary }) => summary);
}

export interface SearchHit {
  id: string;
  title: string;
  body: string;
  list: { slug: string; title: string; author: string };
}

/**
 * Gifts whose words match, across every list this person can see. Ideas other
 * people added to this person's own list are never among them.
 */
export async function searchFor(db: Db, userId: string, rawQuery: string): Promise<SearchHit[]> {
  // The two databases disagree on how to escape a wildcard, so wildcards are simply dropped.
  const query = rawQuery.replace(/[\\%_]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  if (query.length < 2) return [];
  const lists = await listsFor(db, userId);
  if (lists.length === 0) return [];
  const bySlug = new Map(lists.map((l) => [l.slug, l]));
  const pattern = `%${query}%`;
  const rows = await db
    .selectFrom("entries")
    .innerJoin("lists", "lists.id", "entries.list_id")
    .select(["entries.id", "entries.title", "entries.body", "entries.suggestion", "lists.slug"])
    .where("lists.slug", "in", [...bySlug.keys()])
    .where("entries.removed_at", "is", null)
    .where((eb) => eb.or([eb("entries.title", "like", pattern), eb("entries.body", "like", pattern)]))
    .orderBy("entries.position")
    .limit(60)
    .execute();
  const hits: SearchHit[] = [];
  for (const row of rows) {
    const list = bySlug.get(row.slug)!;
    if (row.suggestion && list.mine && list.forSelf) continue;
    hits.push({ id: row.id, title: row.title, body: row.body, list: { slug: list.slug, title: list.title, author: list.author.name } });
  }
  return hits;
}

export async function renameList(db: Db, list: ListRow, userId: string, rawTitle: unknown): Promise<void> {
  const relation = await relationTo(db, list, userId);
  if (!relation.canEdit) throw new AppError(403, "Only the person who wrote a list can rename it.");
  await db.updateTable("lists").set({ title: cleanTitle(rawTitle), updated_at: now() }).where("id", "=", list.id).execute();
}

export async function deleteList(db: Db, list: ListRow, userId: string): Promise<void> {
  const relation = await relationTo(db, list, userId);
  if (!relation.canEdit) throw new AppError(403, "Only the person who wrote a list can delete it.");
  await db.transaction().execute(async (trx) => {
    const ids = (await trx.selectFrom("entries").select("id").where("list_id", "=", list.id).execute()).map((e) => e.id);
    await destroyEntries(trx, ids);
    await trx.deleteFrom("list_access").where("list_id", "=", list.id).execute();
    await trx.deleteFrom("list_visits").where("list_id", "=", list.id).execute();
    await trx.deleteFrom("lists").where("id", "=", list.id).execute();
  });
}

/* ---------- what one viewer may see ---------- */

/**
 * The list as this viewer may see it, or null if they may not see it at all.
 * Who is getting what, ideas from others and removed entries are left out
 * here, on the server, so anything a viewer shouldn't know never reaches
 * their browser.
 */
export async function buildView(db: Db, list: ListRow, viewer: Person | null): Promise<ListView | null> {
  const relation = await relationTo(db, list, viewer?.id ?? null);
  if (relation.role === "none") return null;

  const author = await db.selectFrom("users").select(["id", "name"]).where("id", "=", list.author_id).executeTakeFirstOrThrow();

  let query = db.selectFrom("entries").selectAll().where("list_id", "=", list.id);
  if (!relation.seesClaims) query = query.where("suggestion", "=", 0).where("removed_at", "is", null);
  const rows = await query.orderBy("position").orderBy("created_at").execute();

  // Who is getting what is only looked up at all for someone allowed to see it.
  const getters = new Map<string, { user_id: string; name: string; seen_content_at: number }[]>();
  const adders = new Map<string, string>();
  if (relation.seesClaims && rows.length) {
    const found = await db
      .selectFrom("claims")
      .innerJoin("users", "users.id", "claims.user_id")
      .select(["claims.entry_id", "claims.user_id", "claims.seen_content_at", "users.name"])
      .where("claims.entry_id", "in", rows.map((r) => r.id))
      .orderBy("claims.created_at")
      .execute();
    for (const c of found) getters.set(c.entry_id, [...(getters.get(c.entry_id) ?? []), c]);
    const adderIds = [...new Set(rows.filter((r) => r.suggestion).map((r) => r.added_by))];
    if (adderIds.length) {
      for (const u of await db.selectFrom("users").select(["id", "name"]).where("id", "in", adderIds).execute()) adders.set(u.id, u.name);
    }
  }

  const previews = await previewsFor(db, rows.flatMap((r) => extractLinks(r.body)));
  // The secret chat, like who is getting what, is only looked up for someone allowed to know of it.
  const chats = relation.seesClaims && viewer ? await chatSummaries(db, rows.map((r) => r.id), viewer.id) : null;

  const entries: EntryView[] = [];
  const ideas: EntryView[] = [];
  let removedCount = 0;
  for (const row of rows) {
    let people = getters.get(row.id) ?? [];
    if (row.removed_at != null && row.suggestion) {
      // Taking your own idea off a list takes you off it as well. You are
      // not shown it again, and nobody is told you are still getting it.
      if (row.added_by === viewer?.id) continue;
      people = people.filter((p) => p.user_id !== row.added_by);
    }
    const own = people.find((p) => p.user_id === viewer?.id);
    if (row.removed_at != null) {
      const fromTheListItself = !row.suggestion;
      if (relation.canEdit && fromTheListItself) {
        // The author finds these on the list's page of removed gifts instead.
        if (row.kind === "gift") removedCount += 1;
        continue;
      }
      // For anyone else a removed entry lives on only while they are getting it.
      if (!own) continue;
    }
    const view: EntryView = {
      id: row.id,
      kind: row.kind,
      title: row.title,
      body: row.body,
      image: row.image,
      links: extractLinks(row.body).map((url) => previews.get(url)!),
    };
    if (relation.seesClaims) {
      const asPerson = (p: { user_id: string; name: string }): Person => ({ id: p.user_id, name: p.name });
      view.getting = [...(own ? [asPerson(own)] : []), ...people.filter((p) => p !== own).map(asPerson)];
      view.mine = Boolean(own);
      view.changed = own ? own.seen_content_at < row.content_at : false;
      if (row.removed_at != null) view.removed = true;
      if (row.kind === "gift") view.chat = chats?.get(row.id) ?? { said: 0, newest: 0 };
    }
    if (row.suggestion) {
      view.suggestedBy = { id: row.added_by, name: adders.get(row.added_by) ?? "Someone" };
      ideas.push(view);
    } else entries.push(view);
  }

  // An author who may not see who is getting what still needs the count of what they removed.
  if (relation.canEdit && !relation.seesClaims) {
    const counted = await db
      .selectFrom("entries")
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .where("list_id", "=", list.id)
      .where("suggestion", "=", 0)
      .where("kind", "=", "gift")
      .where("removed_at", "is not", null)
      .executeTakeFirst();
    removedCount = Number(counted?.n ?? 0);
  }

  return {
    list: { id: list.id, slug: list.slug, title: list.title, forSelf: list.for_self === 1, author },
    relation,
    viewer,
    entries,
    ideas,
    lastVisit: relation.seesClaims && viewer ? await lastVisit(db, list.id, viewer.id) : 0,
    removedCount,
  };
}

/**
 * A list as it goes on paper. A file can end up in front of anyone, the
 * person the list is for included, so this is the same for whoever asks: the
 * list's own gifts and notes. Who is getting what, other people's ideas and
 * the secret chat are never read here.
 */
export async function paperList(db: Db, list: ListRow, viewerId: string | null): Promise<PaperList | null> {
  const relation = await relationTo(db, list, viewerId);
  if (relation.role === "none") return null;
  const author = await db.selectFrom("users").select("name").where("id", "=", list.author_id).executeTakeFirstOrThrow();
  const rows = await db
    .selectFrom("entries")
    .select(["kind", "title", "body", "image"])
    .where("list_id", "=", list.id)
    .where("suggestion", "=", 0)
    .where("removed_at", "is", null)
    .orderBy("position")
    .orderBy("created_at")
    .execute();
  const previews = await previewsFor(db, rows.flatMap((r) => extractLinks(r.body)));
  return {
    title: list.title,
    author: author.name,
    forSelf: list.for_self === 1,
    entries: rows.map((r) => ({ kind: r.kind, title: r.title, body: r.body, image: r.image, links: extractLinks(r.body).map((url) => previews.get(url)!) })),
  };
}

/* ---------- saving ---------- */

const OWN_IMAGE = /^\/img\/[A-Za-z0-9_-]{10,40}$/;

/** The most gifts and notes one list, or one person's ideas on it, can hold. */
export const MAX_ENTRIES = 400;

/**
 * How long a removed idea is kept before it is deleted. Undoing a removal
 * needs only seconds of this. The rest errs on the side of deleting less:
 * nothing on the pages brings such an idea back, but for two days it and
 * what was said about it can still be found in the database.
 */
export const REMOVED_IDEA_KEPT_FOR = 48 * 60 * 60 * 1000;

function cleanImage(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw) return null;
  if (OWN_IMAGE.test(raw)) return raw;
  if (raw.length > 600) return null;
  try {
    return new URL(raw).protocol === "https:" ? raw : null;
  } catch {
    return null;
  }
}

function cleanDrafts(raw: unknown): EntryDraft[] {
  if (!Array.isArray(raw) || raw.length > MAX_ENTRIES) throw new AppError(400, "That list couldn’t be saved.");
  const seen = new Set<string>();
  const drafts: EntryDraft[] = [];
  for (const item of raw as Record<string, unknown>[]) {
    const id = typeof item?.id === "string" ? item.id : "";
    if (!ID_PATTERN.test(id) || seen.has(id)) throw new AppError(400, "That list couldn’t be saved.");
    seen.add(id);
    const kind = item.kind === "note" ? "note" : "gift";
    // Line breaks are kept, and one blank line between paragraphs, but no more than that.
    const body = typeof item.body === "string" ? item.body.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 5000) : "";
    const title = kind === "gift" && typeof item.title === "string" ? item.title.replace(/\s+/g, " ").trim().slice(0, 300) : "";
    const image = kind === "gift" ? cleanImage(item.image) : null;
    // An entry with nothing in it was never written; leave it out.
    if (!title && !body && !image) continue;
    drafts.push({ id, kind, title, body, image });
  }
  return drafts;
}

/**
 * Replaces one person's entries on a list with what they have now written.
 *
 * `scope` says which entries: "list" is the list itself, which only someone
 * who may edit it can save; "ideas" is the saver's own ideas on someone
 * else's list.
 *
 * What happens to an entry that has gone missing depends on what it was:
 *
 * - A gift on the list itself is set aside, never destroyed, so its author
 *   can put it back later. Sending it again brings it straight back, which
 *   is how undo works.
 * - A note is simply deleted. It is a paragraph of text, not a thing anyone
 *   was planning around.
 * - An idea is deleted, unless someone else is getting it. Then it is kept
 *   for them, marked as removed, so their plans don't silently vanish.
 *
 * Returns how many gifts are now set aside from the list.
 */
export async function saveEntries(db: Db, list: ListRow, userId: string, scope: "list" | "ideas", raw: unknown): Promise<{ removed: number }> {
  const drafts = cleanDrafts(raw);
  const relation = await relationTo(db, list, userId);
  if (relation.role === "none") throw new AppError(404, GONE);
  if (scope === "list" ? !relation.canEdit : !relation.canSuggest) throw new AppError(403, "You can’t change this list.");
  const suggestion = scope === "ideas" ? 1 : 0;
  const at = now();

  return db.transaction().execute(async (trx) => {
    let query = trx.selectFrom("entries").selectAll().where("list_id", "=", list.id).where("suggestion", "=", suggestion);
    if (suggestion) query = query.where("added_by", "=", userId);
    const existing = new Map<string, EntriesTable>((await query.execute()).map((e) => [e.id, e]));

    for (let position = 0; position < drafts.length; position++) {
      const d = drafts[position];
      const old = existing.get(d.id);
      if (!old) {
        try {
          await trx
            .insertInto("entries")
            .values({ ...d, list_id: list.id, position, added_by: userId, suggestion, removed_at: null, content_at: at, created_at: at })
            .execute();
        } catch (e) {
          // The id belongs to an entry this person may not write to.
          if (isUniqueViolation(e)) throw new AppError(409, "That list couldn’t be saved. Reload the page and try again.");
          throw e;
        }
        continue;
      }
      existing.delete(d.id);
      const contentChanged = old.kind !== d.kind || old.title !== d.title || old.body !== d.body || old.image !== d.image;
      const comingBack = old.removed_at != null;
      if (contentChanged || comingBack || old.position !== position) {
        await trx
          .updateTable("entries")
          .set({
            position,
            // Always later than before, even for two saves within one tick of the clock.
            ...(contentChanged ? { ...d, content_at: Math.max(at, old.content_at + 1) } : {}),
            ...(comingBack ? { removed_at: null } : {}),
          })
          .where("id", "=", d.id)
          .execute();
      }
    }

    const toDestroy: string[] = [];
    for (const gone of existing.values()) {
      const othersGetting = async () =>
        Boolean(await trx.selectFrom("claims").select("user_id").where("entry_id", "=", gone.id).where("user_id", "!=", userId).executeTakeFirst());
      if (gone.removed_at != null) {
        // An idea its own author removed, which nobody else is getting, has
        // been kept as long as it is going to be.
        if (suggestion && gone.removed_at < at - REMOVED_IDEA_KEPT_FOR && !(await othersGetting())) toDestroy.push(gone.id);
        continue;
      }
      let keep = !suggestion && gone.kind === "gift";
      if (suggestion) {
        // An idea is kept while someone else is getting it. One that anyone
        // has said anything about, or is down as getting, is also kept for
        // now, so that undoing the removal brings all of that back with it.
        const said = await trx.selectFrom("messages").select("id").where("entry_id", "=", gone.id).executeTakeFirst();
        const got = await trx.selectFrom("claims").select("user_id").where("entry_id", "=", gone.id).executeTakeFirst();
        keep = Boolean(said || got);
      }
      if (keep) await trx.updateTable("entries").set({ removed_at: at }).where("id", "=", gone.id).execute();
      else toDestroy.push(gone.id);
    }
    await destroyEntries(trx, toDestroy);

    await trx.updateTable("lists").set({ updated_at: at }).where("id", "=", list.id).execute();
    return { removed: suggestion ? 0 : await countRemoved(trx, list.id) };
  });
}

/* ---------- gifts taken off a list ---------- */

async function countRemoved(db: Db | Trx, listId: string): Promise<number> {
  const row = await db
    .selectFrom("entries")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("list_id", "=", listId)
    .where("suggestion", "=", 0)
    .where("kind", "=", "gift")
    .where("removed_at", "is not", null)
    .executeTakeFirst();
  return Number(row?.n ?? 0);
}

/** The gifts a list's author has taken off it, most recently removed first. Says nothing of who was getting them. */
export async function removedGifts(db: Db, list: ListRow, userId: string): Promise<RemovedGift[]> {
  const relation = await relationTo(db, list, userId);
  if (!relation.canEdit) throw new AppError(404, GONE);
  return db
    .selectFrom("entries")
    .select(["id", "title", "body", "image"])
    .where("list_id", "=", list.id)
    .where("suggestion", "=", 0)
    .where("kind", "=", "gift")
    .where("removed_at", "is not", null)
    .orderBy("removed_at", "desc")
    .execute();
}

const FULL = "This list is full. Take something off it before putting anything back.";

/** Whether the list already holds as much as it can, so that nothing can be put back on it. */
export async function isFull(db: Db, list: ListRow): Promise<boolean> {
  const row = await db
    .selectFrom("entries")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("list_id", "=", list.id)
    .where("suggestion", "=", 0)
    .where("removed_at", "is", null)
    .executeTakeFirst();
  return Number(row?.n ?? 0) >= MAX_ENTRIES;
}

/**
 * Puts a removed gift back on its list, as near as possible to where it was.
 * Anyone who was getting it still is.
 */
export async function restoreEntry(db: Db, list: ListRow, userId: string, entryId: string): Promise<void> {
  const relation = await relationTo(db, list, userId);
  if (!relation.canEdit) throw new AppError(403, "Only the person who wrote a list can put things back on it.");
  await db.transaction().execute(async (trx) => {
    const entry = await trx.selectFrom("entries").selectAll().where("id", "=", entryId).where("list_id", "=", list.id).where("suggestion", "=", 0).executeTakeFirst();
    if (!entry || entry.removed_at == null) throw new AppError(404, "That isn’t among the removed gifts any more.");
    const live = await trx
      .selectFrom("entries")
      .select(["id", "position"])
      .where("list_id", "=", list.id)
      .where("suggestion", "=", 0)
      .where("removed_at", "is", null)
      .orderBy("position")
      .orderBy("created_at")
      .execute();
    // One more would be more than the list can be saved with afterwards.
    if (live.length >= MAX_ENTRIES) throw new AppError(409, FULL);
    const order = live.map((e) => e.id);
    order.splice(Math.min(Math.max(entry.position, 0), order.length), 0, entry.id);
    await trx.updateTable("entries").set({ removed_at: null }).where("id", "=", entry.id).execute();
    const was = new Map([...live.map((e) => [e.id, e.position] as const), [entry.id, -1] as const]);
    for (let position = 0; position < order.length; position++) {
      if (was.get(order[position]) !== position) await trx.updateTable("entries").set({ position }).where("id", "=", order[position]).execute();
    }
    await trx.updateTable("lists").set({ updated_at: now() }).where("id", "=", list.id).execute();
  });
}
