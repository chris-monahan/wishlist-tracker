import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messagesFor, say } from "@/server/chat";
import { claimEntry, unclaimEntry } from "@/server/claims";
import { buildView, getListBySlug, listsFor, REMOVED_IDEA_KEPT_FOR, saveEntries, type ListRow } from "@/server/lists";
import { gift, person, world, type World } from "./helpers";

let w: World;
let adas: ListRow;

beforeEach(async () => {
  w = await world();
  const mine = (await listsFor(w.db, w.ada.id)).find((l) => l.mine)!;
  adas = (await getListBySlug(w.db, mine.slug))!;
});

afterEach(() => {
  vi.useRealTimers();
});

const ideasSeenBy = async (who: World["ben"]) => (await buildView(w.db, adas, person(who)))!.ideas;
const rowsOf = async (table: "entries" | "claims" | "messages") => (await w.db.selectFrom(table).selectAll().execute()).length;

describe("taking your own idea off a list", () => {
  it("can be undone with everything that was said and done about it", async () => {
    const washbag = gift("A washbag");
    await saveEntries(w.db, adas, w.ben.id, "ideas", [washbag]);
    await claimEntry(w.db, washbag.id, w.ben.id);
    await say(w.db, washbag.id, w.cleo.id, "Good idea. Blue, I think.");

    await saveEntries(w.db, adas, w.ben.id, "ideas", []);
    expect(await ideasSeenBy(w.ben)).toEqual([]);
    expect(await ideasSeenBy(w.cleo)).toEqual([]);

    // Undo sends the idea again, as it was.
    await saveEntries(w.db, adas, w.ben.id, "ideas", [washbag]);
    const [back] = await ideasSeenBy(w.ben);
    expect(back).toMatchObject({ title: "A washbag", mine: true, chat: { said: 1 } });
    expect(back.removed).toBeUndefined();
    expect((await messagesFor(w.db, washbag.id, w.cleo.id)).map((m) => m.kind)).toEqual(["getting", "said"]);
  });

  it("is kept out of sight for two days, and then goes for good", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const washbag = gift("A washbag");
    await saveEntries(w.db, adas, w.ben.id, "ideas", [washbag]);
    await claimEntry(w.db, washbag.id, w.ben.id);
    await say(w.db, washbag.id, w.cleo.id, "Good idea.");
    await saveEntries(w.db, adas, w.ben.id, "ideas", []);
    expect(await rowsOf("entries")).toBe(1);

    const removedAt = Date.now();
    expect(REMOVED_IDEA_KEPT_FOR).toBe(48 * 60 * 60 * 1000);

    // A day and a half on it is still there, with what was said about it, though nobody is shown it.
    const slippers = gift("Slippers");
    vi.setSystemTime(removedAt + 36 * 60 * 60 * 1000);
    await saveEntries(w.db, adas, w.ben.id, "ideas", [slippers]);
    expect((await ideasSeenBy(w.ben)).map((e) => e.title)).toEqual(["Slippers"]);
    expect(await rowsOf("entries")).toBe(2);
    expect(await rowsOf("messages")).toBe(2);

    vi.setSystemTime(removedAt + REMOVED_IDEA_KEPT_FOR + 1000);
    await saveEntries(w.db, adas, w.ben.id, "ideas", [{ ...slippers, body: "Size 9." }]);
    expect((await ideasSeenBy(w.ben)).map((e) => e.title)).toEqual(["Slippers"]);
    expect(await rowsOf("entries")).toBe(1);
    expect(await rowsOf("claims")).toBe(0);
    expect(await rowsOf("messages")).toBe(0);
  });

  it("leaves no trace at once when nothing was said or done about it", async () => {
    await saveEntries(w.db, adas, w.ben.id, "ideas", [gift("A washbag")]);
    await saveEntries(w.db, adas, w.ben.id, "ideas", []);
    expect(await rowsOf("entries")).toBe(0);
  });

  it("takes you off it, while keeping it for anyone else who is getting it", async () => {
    const washbag = gift("A washbag");
    await saveEntries(w.db, adas, w.ben.id, "ideas", [washbag]);
    await claimEntry(w.db, washbag.id, w.ben.id);
    await claimEntry(w.db, washbag.id, w.cleo.id);
    await saveEntries(w.db, adas, w.ben.id, "ideas", []);

    // Ben is not warned about what he did himself, and Cleo is not told he is still getting it.
    expect(await ideasSeenBy(w.ben)).toEqual([]);
    const [kept] = await ideasSeenBy(w.cleo);
    expect(kept).toMatchObject({ title: "A washbag", removed: true, mine: true });
    expect(kept.getting!.map((p) => p.name)).toEqual(["Cleo"]);

    // It was only being kept for Cleo, and goes when she lets go.
    await unclaimEntry(w.db, washbag.id, w.cleo.id);
    expect(await rowsOf("entries")).toBe(0);
    expect(await rowsOf("claims")).toBe(0);
  });
});

describe("saying you are getting something", () => {
  it("is not recorded at all if its line in the chat cannot be written", async () => {
    const scarf = gift("A scarf");
    await saveEntries(w.db, adas, w.ada.id, "list", [scarf]);
    // Stands in for the database failing between the two writes.
    await w.db.schema.alterTable("messages").renameTo("messages_away").execute();
    await expect(claimEntry(w.db, scarf.id, w.ben.id)).rejects.toThrow();
    expect(await rowsOf("claims")).toBe(0);

    await w.db.schema.alterTable("messages_away").renameTo("messages").execute();
    await claimEntry(w.db, scarf.id, w.ben.id);
    await claimEntry(w.db, scarf.id, w.ben.id);
    expect(await rowsOf("claims")).toBe(1);
    expect((await messagesFor(w.db, scarf.id, w.cleo.id)).map((m) => m.kind)).toEqual(["getting"]);
  });
});
