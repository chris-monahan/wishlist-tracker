import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lastVisit, messagesFor, recordVisit, say, unsay } from "@/server/chat";
import { claimEntry, SECOND_THOUGHTS, unclaimEntry } from "@/server/claims";
import { buildView, createList, getListBySlug, listsFor, restoreEntry, saveEntries, type ListRow } from "@/server/lists";
import { gift, note, person, world, type World } from "./helpers";

let w: World;
let adas: ListRow;
const books = gift("Some books this year");
const aside = note("Nothing too big.");

beforeEach(async () => {
  w = await world();
  const mine = (await listsFor(w.db, w.ada.id)).find((l) => l.mine)!;
  adas = (await getListBySlug(w.db, mine.slug))!;
  await saveEntries(w.db, adas, w.ada.id, "list", [books, aside]);
});

afterEach(() => {
  vi.useRealTimers();
});

/** Lets the tests move the clock on. Only the clock is faked; everything else runs as normal. */
function clock() {
  vi.useFakeTimers({ toFake: ["Date"] });
  return { pass: (ms: number) => vi.setSystemTime(Date.now() + ms) };
}

describe("the secret chat on a gift", () => {
  it("is shared between the people who might give it", async () => {
    await say(w.db, books.id, w.ben.id, "  I’ll get the new one about maps.  ");
    await say(w.db, books.id, w.cleo.id, "Then I’ll do fiction.");
    const forCleo = await messagesFor(w.db, books.id, w.cleo.id);
    expect(forCleo.map((m) => [m.by.name, m.body, m.mine])).toEqual([
      ["Ben", "I’ll get the new one about maps.", false],
      ["Cleo", "Then I’ll do fiction.", true],
    ]);
  });

  it("is never sent to the person the list is for, in any form", async () => {
    await say(w.db, books.id, w.ben.id, "A surprise is planned.");
    await claimEntry(w.db, books.id, w.ben.id);
    const view = (await buildView(w.db, adas, person(w.ada)))!;
    expect(JSON.stringify(view)).not.toContain("chat");
    expect(view.lastVisit).toBe(0);
    await expect(messagesFor(w.db, books.id, w.ada.id)).rejects.toMatchObject({ status: 403 });
    await expect(say(w.db, books.id, w.ada.id, "What surprise?")).rejects.toMatchObject({ status: 403 });
  });

  it("is not there for someone who isn't signed in", async () => {
    await say(w.db, books.id, w.ben.id, "A surprise is planned.");
    expect(JSON.stringify(await buildView(w.db, adas, null))).not.toContain("chat");
  });

  it("records it when someone starts getting the gift, and when they later change their mind", async () => {
    const time = clock();
    await claimEntry(w.db, books.id, w.ben.id);
    await claimEntry(w.db, books.id, w.ben.id);
    time.pass(SECOND_THOUGHTS + 1000);
    await unclaimEntry(w.db, books.id, w.ben.id);
    expect((await messagesFor(w.db, books.id, w.cleo.id)).map((m) => [m.by.name, m.kind])).toEqual([
      ["Ben", "getting"],
      ["Ben", "not_getting"],
    ]);
  });

  it("leaves no trace of a press that is taken back within a few seconds", async () => {
    const time = clock();
    await claimEntry(w.db, books.id, w.ben.id);
    await say(w.db, books.id, w.ben.id, "Big one.");
    time.pass(SECOND_THOUGHTS - 5000);
    await unclaimEntry(w.db, books.id, w.ben.id);
    // What they typed in the meantime stays; the line about getting it is gone, and none is added.
    expect((await messagesFor(w.db, books.id, w.cleo.id)).map((m) => m.kind)).toEqual(["said"]);
    expect((await buildView(w.db, adas, person(w.cleo)))!.entries[0].getting).toEqual([]);
  });

  it("treats a hasty “not any more” the same way", async () => {
    const time = clock();
    await claimEntry(w.db, books.id, w.ben.id);
    time.pass(SECOND_THOUGHTS * 3);
    await unclaimEntry(w.db, books.id, w.ben.id);
    time.pass(3000);
    await claimEntry(w.db, books.id, w.ben.id);
    expect((await messagesFor(w.db, books.id, w.cleo.id)).map((m) => m.kind)).toEqual(["getting"]);
    expect((await buildView(w.db, adas, person(w.cleo)))!.entries[0].getting).toMatchObject([{ name: "Ben" }]);
  });

  it("only forgives the latest press, and only one person's own", async () => {
    const time = clock();
    await claimEntry(w.db, books.id, w.ben.id);
    time.pass(2000);
    await claimEntry(w.db, books.id, w.cleo.id);
    time.pass(SECOND_THOUGHTS - 1000);
    // Ben's is on record by now; Cleo's is still fresh and is hers to take back.
    await unclaimEntry(w.db, books.id, w.cleo.id);
    await unclaimEntry(w.db, books.id, w.ben.id);
    expect((await messagesFor(w.db, books.id, w.cleo.id)).map((m) => [m.by.name, m.kind])).toEqual([
      ["Ben", "getting"],
      ["Ben", "not_getting"],
    ]);
  });

  it("lets you take back what you typed, but not anyone else's words or the app's own lines", async () => {
    const time = clock();
    await say(w.db, books.id, w.ben.id, "Oops.");
    time.pass(1000);
    await claimEntry(w.db, books.id, w.ben.id);
    const [typed, announced] = await messagesFor(w.db, books.id, w.ben.id);
    await expect(unsay(w.db, typed.id, w.cleo.id)).rejects.toMatchObject({ status: 404 });
    await expect(unsay(w.db, announced.id, w.ben.id)).rejects.toMatchObject({ status: 404 });
    await unsay(w.db, typed.id, w.ben.id);
    expect((await messagesFor(w.db, books.id, w.ben.id)).map((m) => m.kind)).toEqual(["getting"]);
  });

  it("turns down an empty message and one on a note", async () => {
    await expect(say(w.db, books.id, w.ben.id, "   ")).rejects.toMatchObject({ status: 400 });
    await expect(say(w.db, aside.id, w.ben.id, "Hello")).rejects.toMatchObject({ status: 404 });
  });

  it("is summed up on the list: how much has been typed, and when anyone else last added to it", async () => {
    await claimEntry(w.db, books.id, w.ben.id);
    await say(w.db, books.id, w.ben.id, "Maps.");
    const forBen = (await buildView(w.db, adas, person(w.ben)))!;
    expect(forBen.entries[0].chat).toEqual({ said: 1, newest: 0 });
    expect(forBen.entries[1].chat).toBeUndefined();
    const forCleo = (await buildView(w.db, adas, person(w.cleo)))!;
    expect(forCleo.entries[0].chat).toMatchObject({ said: 1 });
    expect(forCleo.entries[0].chat!.newest).toBeGreaterThan(0);
  });

  it("stays with a gift that is taken off the list and put back", async () => {
    await say(w.db, books.id, w.ben.id, "Maps.");
    await saveEntries(w.db, adas, w.ada.id, "list", [aside]);
    await saveEntries(w.db, adas, w.ada.id, "list", [books, aside]);
    expect(await messagesFor(w.db, books.id, w.cleo.id)).toHaveLength(1);
  });

  it("can be used by the author of a list kept for someone else", async () => {
    const kept = await createList(w.db, w.ada.id, { title: "Xmas for the little one", forSelf: false });
    const bear = gift("A bear");
    await saveEntries(w.db, kept, w.ada.id, "list", [bear]);
    await say(w.db, bear.id, w.ada.id, "She has a brown one already.");
    expect(await messagesFor(w.db, bear.id, w.ben.id)).toHaveLength(1);
  });
});

describe("when someone last looked at a list", () => {
  it("is remembered per person, and reported as it stood before the current look", async () => {
    expect((await buildView(w.db, adas, person(w.ben)))!.lastVisit).toBe(0);
    await recordVisit(w.db, adas.id, w.ben.id);
    const first = await lastVisit(w.db, adas.id, w.ben.id);
    expect(first).toBeGreaterThan(0);
    expect((await buildView(w.db, adas, person(w.ben)))!.lastVisit).toBe(first);
    expect((await buildView(w.db, adas, person(w.cleo)))!.lastVisit).toBe(0);
    await recordVisit(w.db, adas.id, w.ben.id);
    expect(await lastVisit(w.db, adas.id, w.ben.id)).toBeGreaterThanOrEqual(first);
  });
});

describe("the chat on something taken off a list", () => {
  const refused = { status: 404 };
  const shownTo = async (who: World["ben"], id = books.id) => {
    const view = (await buildView(w.db, adas, person(who)))!;
    return [...view.entries, ...view.ideas].some((e) => e.id === id);
  };

  it("stays with the people getting it, and is closed to everyone else until it is put back", async () => {
    await claimEntry(w.db, books.id, w.ben.id);
    await say(w.db, books.id, w.cleo.id, "I might get one too.");
    const cleos = (await messagesFor(w.db, books.id, w.cleo.id)).find((m) => m.mine)!;
    await saveEntries(w.db, adas, w.ada.id, "list", [aside]);

    // Ben is getting it: the list still shows it to him, and so does the chat.
    expect(await shownTo(w.ben)).toBe(true);
    expect(await messagesFor(w.db, books.id, w.ben.id)).toHaveLength(2);
    await say(w.db, books.id, w.ben.id, "It has gone from the list, I see.");

    // Cleo is not: the list shows her nothing, and the chat matches it, even if her page still knows the gift.
    expect(await shownTo(w.cleo)).toBe(false);
    await expect(messagesFor(w.db, books.id, w.cleo.id)).rejects.toMatchObject(refused);
    await expect(say(w.db, books.id, w.cleo.id, "Hello?")).rejects.toMatchObject(refused);
    await expect(unsay(w.db, cleos.id, w.cleo.id)).rejects.toMatchObject(refused);

    // Once Ben lets go it is in front of nobody.
    await unclaimEntry(w.db, books.id, w.ben.id);
    await expect(messagesFor(w.db, books.id, w.ben.id)).rejects.toMatchObject(refused);

    // Put back, it is as it was for both of them, with nothing lost.
    await restoreEntry(w.db, adas, w.ada.id, books.id);
    expect((await messagesFor(w.db, books.id, w.cleo.id)).filter((m) => m.kind === "said")).toHaveLength(2);
    await say(w.db, books.id, w.cleo.id, "Back again.");
  });

  it("is closed to whoever took their own idea off, and open to someone else still getting it", async () => {
    const washbag = gift("A washbag");
    await saveEntries(w.db, adas, w.ben.id, "ideas", [washbag]);
    await claimEntry(w.db, washbag.id, w.ben.id);
    await claimEntry(w.db, washbag.id, w.cleo.id);
    await saveEntries(w.db, adas, w.ben.id, "ideas", []);

    expect(await shownTo(w.cleo, washbag.id)).toBe(true);
    expect(await messagesFor(w.db, washbag.id, w.cleo.id)).toHaveLength(2);
    expect(await shownTo(w.ben, washbag.id)).toBe(false);
    await expect(messagesFor(w.db, washbag.id, w.ben.id)).rejects.toMatchObject(refused);
  });

  it("is closed to someone keeping the list who took the gift off, though they were getting it", async () => {
    const kept = await createList(w.db, w.ada.id, { title: "For the little one", forSelf: false });
    const blocks = gift("Wooden blocks");
    await saveEntries(w.db, kept, w.ada.id, "list", [blocks]);
    await claimEntry(w.db, blocks.id, w.ada.id);
    await claimEntry(w.db, blocks.id, w.ben.id);
    await saveEntries(w.db, kept, w.ada.id, "list", []);

    expect((await buildView(w.db, kept, person(w.ada)))!.entries).toEqual([]);
    await expect(messagesFor(w.db, blocks.id, w.ada.id)).rejects.toMatchObject(refused);
    expect((await buildView(w.db, kept, person(w.ben)))!.entries).toHaveLength(1);
    expect(await messagesFor(w.db, blocks.id, w.ben.id)).toHaveLength(2);
  });
});
