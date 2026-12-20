import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messagesFor, say } from "@/server/chat";
import { claimEntry, unclaimEntry } from "@/server/claims";
import { buildView, getListBySlug, listsFor, MAX_ENTRIES, REMOVED_IDEA_KEPT_FOR, saveEntries, type ListRow } from "@/server/lists";
import { clearOut, holdsSecret, restoreRemoved } from "@/server/upkeep";
import { gift, note, person, world, type World } from "./helpers";

let w: World;
let adas: ListRow;

const ownList = async (userId: string): Promise<ListRow> => {
  const mine = (await listsFor(w.db, userId)).find((l) => l.mine)!;
  return (await getListBySlug(w.db, mine.slug))!;
};

beforeEach(async () => {
  w = await world();
  adas = await ownList(w.ada.id);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const rowsOf = async (table: "entries" | "claims" | "messages") => (await w.db.selectFrom(table).selectAll().execute()).length;
const HOUR = 60 * 60 * 1000;

describe("the regular clearing-out", () => {
  it("deletes a removed idea, and all that hung off it, once it has been kept two days", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const washbag = gift("A washbag");
    const slippers = gift("Slippers");
    await saveEntries(w.db, adas, w.ben.id, "ideas", [washbag, slippers]);
    await claimEntry(w.db, washbag.id, w.ben.id);
    await say(w.db, washbag.id, w.cleo.id, "Good idea.");
    await saveEntries(w.db, adas, w.ben.id, "ideas", [slippers]);
    const removedAt = Date.now();
    expect(REMOVED_IDEA_KEPT_FOR).toBe(48 * HOUR);

    vi.setSystemTime(removedAt + 47 * HOUR);
    expect(await clearOut(w.db)).toEqual({ ideas: 0 });
    expect(await rowsOf("messages")).toBe(2);

    vi.setSystemTime(removedAt + 49 * HOUR);
    expect(await clearOut(w.db)).toEqual({ ideas: 1 });
    expect(await rowsOf("claims")).toBe(0);
    expect(await rowsOf("messages")).toBe(0);
    // A second run finds nothing to do, and the ideas still on the list are untouched.
    expect(await clearOut(w.db)).toEqual({ ideas: 0 });
    expect((await buildView(w.db, adas, person(w.ben)))!.ideas.map((e) => e.title)).toEqual(["Slippers"]);
  });

  it("leaves a removed idea alone while someone other than its author is getting it", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const washbag = gift("A washbag");
    await saveEntries(w.db, adas, w.ben.id, "ideas", [washbag]);
    await claimEntry(w.db, washbag.id, w.ben.id);
    await claimEntry(w.db, washbag.id, w.cleo.id);
    await saveEntries(w.db, adas, w.ben.id, "ideas", []);

    vi.setSystemTime(Date.now() + 72 * HOUR);
    expect(await clearOut(w.db)).toEqual({ ideas: 0 });
    expect((await buildView(w.db, adas, person(w.cleo)))!.ideas).toHaveLength(1);

    await unclaimEntry(w.db, washbag.id, w.cleo.id);
    expect(await clearOut(w.db)).toEqual({ ideas: 1 });
    expect(await rowsOf("entries")).toBe(0);
  });

  it("never touches a gift removed from a list by its author", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const scarf = gift("A scarf");
    await saveEntries(w.db, adas, w.ada.id, "list", [scarf]);
    await saveEntries(w.db, adas, w.ada.id, "list", []);
    vi.setSystemTime(Date.now() + 30 * 24 * HOUR);
    expect(await clearOut(w.db)).toEqual({ ideas: 0 });
    expect(await rowsOf("entries")).toBe(1);
  });
});

describe("putting back what someone removed", () => {
  it("returns the gifts taken off the lists a person wrote, with who was getting them", async () => {
    const scarf = gift("A scarf");
    const mug = gift("A mug");
    const book = gift("A book");
    await saveEntries(w.db, adas, w.ada.id, "list", [scarf, note("A note that will not come back."), mug, book]);
    await claimEntry(w.db, scarf.id, w.ben.id);
    await saveEntries(w.db, adas, w.ada.id, "list", [book]);
    const bens = await ownList(w.ben.id);
    await saveEntries(w.db, bens, w.ben.id, "list", [gift("Ben’s own")]);
    await saveEntries(w.db, bens, w.ben.id, "list", []);

    const done = await restoreRemoved(w.db, "gifts", "ADA@example.test");
    expect(done.user).toEqual({ id: w.ada.id, name: "Ada" });
    expect(done.restored.map((r) => r.title).sort()).toEqual(["A mug", "A scarf"]);
    expect(done.restored[0].list).toBe(adas.slug);
    expect(done.skipped).toEqual([]);

    const view = (await buildView(w.db, adas, person(w.ben)))!;
    // Each goes back as near as it can to where it was; the note between them is gone for good.
    expect(view.entries.map((e) => e.title).sort()).toEqual(["A book", "A mug", "A scarf"]);
    expect(view.entries.find((e) => e.title === "A scarf")!.getting!.map((p) => p.name)).toEqual(["Ben"]);
    // Somebody else's removed gift is left where it was.
    expect((await buildView(w.db, bens, person(w.ben)))!.removedCount).toBe(1);
  });

  it("returns the ideas a person took off other people’s lists, by id as well as by email address", async () => {
    const washbag = gift("A washbag");
    await saveEntries(w.db, adas, w.ben.id, "ideas", [washbag]);
    await claimEntry(w.db, washbag.id, w.ben.id);
    await say(w.db, washbag.id, w.cleo.id, "Good idea.");
    await saveEntries(w.db, adas, w.ben.id, "ideas", []);
    await saveEntries(w.db, adas, w.cleo.id, "ideas", [gift("Cleo’s idea")]);
    await saveEntries(w.db, adas, w.cleo.id, "ideas", []);

    const done = await restoreRemoved(w.db, "giftSuggestions", w.ben.id);
    expect(done.restored.map((r) => r.title)).toEqual(["A washbag"]);
    const [back] = (await buildView(w.db, adas, person(w.ben)))!.ideas;
    expect(back).toMatchObject({ title: "A washbag", mine: true, chat: { said: 1 } });
    expect(back.removed).toBeUndefined();
    expect(await messagesFor(w.db, washbag.id, w.cleo.id)).toHaveLength(2);
    // Nothing of Ben's is left to put back, and Cleo's stays removed.
    expect((await restoreRemoved(w.db, "giftSuggestions", "ben@example.test")).restored).toEqual([]);
  });

  it("says what it could not put back, and why", async () => {
    const spare = gift("One too many");
    const full = Array.from({ length: MAX_ENTRIES - 1 }, (_, i) => gift(`Gift ${i + 1}`));
    await saveEntries(w.db, adas, w.ada.id, "list", [spare, ...full]);
    await saveEntries(w.db, adas, w.ada.id, "list", [...full, gift("The last there is room for")]);
    const done = await restoreRemoved(w.db, "gifts", w.ada.id);
    expect(done.restored).toEqual([]);
    expect(done.skipped).toMatchObject([{ title: "One too many", why: expect.stringContaining("full") }]);
  });

  it("refuses a kind of thing it doesn’t know, and a person who isn’t there", async () => {
    await expect(restoreRemoved(w.db, "lists", w.ada.id)).rejects.toMatchObject({ status: 400 });
    await expect(restoreRemoved(w.db, "gifts", "")).rejects.toMatchObject({ status: 400 });
    await expect(restoreRemoved(w.db, "gifts", "nobody@example.test")).rejects.toMatchObject({ status: 404 });
    await expect(restoreRemoved(w.db, "gifts", "no-such-id")).rejects.toMatchObject({ status: 404 });
  });
});

describe("holding a secret", () => {
  const asking = (authorization?: string) => new Request("http://localhost/api/janitor", { headers: authorization ? { authorization } : {} });

  it("opens nothing when no secret has been set", () => {
    vi.stubEnv("CRON_SECRET", "");
    expect(holdsSecret(asking("Bearer "), ["CRON_SECRET"])).toBe(false);
    expect(holdsSecret(asking("Bearer anything"), ["CRON_SECRET", "NEVER_SET"])).toBe(false);
  });

  it("needs the secret itself, as a bearer token", () => {
    // Made up for this test.
    vi.stubEnv("CRON_SECRET", "a-made-up-test-value");
    expect(holdsSecret(asking("Bearer a-made-up-test-value"), ["CRON_SECRET"])).toBe(true);
    expect(holdsSecret(asking("Bearer a-made-up-test-valu"), ["CRON_SECRET"])).toBe(false);
    expect(holdsSecret(asking("a-made-up-test-value"), ["CRON_SECRET"])).toBe(false);
    expect(holdsSecret(asking(), ["CRON_SECRET"])).toBe(false);
    // And only for what it was named for.
    expect(holdsSecret(asking("Bearer a-made-up-test-value"), ["ADMIN_SECRET"])).toBe(false);
  });
});
