import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messagesFor, say } from "@/server/chat";
import { claimEntry, unclaimEntry } from "@/server/claims";
import { buildView, getListBySlug, listsFor, saveEntries, TIME_TO_UNDO, type ListRow } from "@/server/lists";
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

  it("goes for good once the time to undo has passed", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const washbag = gift("A washbag");
    await saveEntries(w.db, adas, w.ben.id, "ideas", [washbag]);
    await claimEntry(w.db, washbag.id, w.ben.id);
    await say(w.db, washbag.id, w.cleo.id, "Good idea.");
    await saveEntries(w.db, adas, w.ben.id, "ideas", []);
    expect(await rowsOf("entries")).toBe(1);

    vi.setSystemTime(Date.now() + TIME_TO_UNDO + 1000);
    await saveEntries(w.db, adas, w.ben.id, "ideas", [gift("Slippers")]);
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
