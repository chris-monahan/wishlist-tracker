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

describe("when a list was last saved", () => {
  const savedAtFor = async (who: World["ben"]) => (await buildView(w.db, adas, person(who)))!.savedAt;

  it("is told to its writer, and to nobody else", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.UTC(2026, 11, 1, 9, 0, 0));
    await saveEntries(w.db, adas, w.ada.id, "list", [gift("Socks")]);
    expect(await savedAtFor(w.ada)).toBe(Date.UTC(2026, 11, 1, 9, 0, 0));
    expect(await savedAtFor(w.ben)).toBeUndefined();
  });

  it("is not moved by an idea someone else adds, which would give the idea away", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.UTC(2026, 11, 1, 9, 0, 0));
    await saveEntries(w.db, adas, w.ada.id, "list", [gift("Socks")]);
    vi.setSystemTime(Date.UTC(2026, 11, 2, 14, 5, 0));
    await saveEntries(w.db, adas, w.ben.id, "ideas", [gift("A washbag")]);
    expect(await savedAtFor(w.ada)).toBe(Date.UTC(2026, 11, 1, 9, 0, 0));
  });
});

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

  it("is kept out of sight, with what was said about it, even when its author carries on writing", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const washbag = gift("A washbag");
    await saveEntries(w.db, adas, w.ben.id, "ideas", [washbag]);
    await claimEntry(w.db, washbag.id, w.ben.id);
    await say(w.db, washbag.id, w.cleo.id, "Good idea.");
    await saveEntries(w.db, adas, w.ben.id, "ideas", []);

    // Saving never deletes an idea, however long ago it was removed. That is the clearing-out's job.
    vi.setSystemTime(Date.now() + REMOVED_IDEA_KEPT_FOR * 3);
    await saveEntries(w.db, adas, w.ben.id, "ideas", [gift("Slippers")]);
    expect((await ideasSeenBy(w.ben)).map((e) => e.title)).toEqual(["Slippers"]);
    expect(await rowsOf("entries")).toBe(2);
    expect(await rowsOf("claims")).toBe(1);
    expect(await rowsOf("messages")).toBe(2);
  });

  it("is kept even when nothing was said or done about it", async () => {
    await saveEntries(w.db, adas, w.ben.id, "ideas", [gift("A washbag")]);
    await saveEntries(w.db, adas, w.ben.id, "ideas", []);
    expect(await ideasSeenBy(w.ben)).toEqual([]);
    expect(await rowsOf("entries")).toBe(1);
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

    // When she lets go nobody is shown it any more, but it is not deleted there and then.
    await unclaimEntry(w.db, washbag.id, w.cleo.id);
    expect(await ideasSeenBy(w.cleo)).toEqual([]);
    expect(await rowsOf("entries")).toBe(1);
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
