import { beforeEach, describe, expect, it } from "vitest";
import { relationFor } from "@/server/access";
import { acknowledgeChange, claimEntry, unclaimEntry } from "@/server/claims";
import { buildView, createList, deleteList, getListBySlug, isFull, listsFor, MAX_ENTRIES, removedGifts, renameList, restoreEntry, saveEntries, searchFor, type ListRow } from "@/server/lists";
import { gift, note, person, world, type World } from "./helpers";

let w: World;
let adas: ListRow;

async function ownList(userId: string): Promise<ListRow> {
  const mine = (await listsFor(w.db, userId)).find((l) => l.mine)!;
  return (await getListBySlug(w.db, mine.slug))!;
}

beforeEach(async () => {
  w = await world();
  adas = await ownList(w.ada.id);
});

describe("who a viewer is to a list", () => {
  const list = { author_id: "a", for_self: 1, link_access: 1 };

  it("treats the author of a list for themselves as its recipient, even when it is also shared with them", () => {
    expect(relationFor(list, "a", true)).toMatchObject({ role: "recipient", seesClaims: false, canClaim: false, canEdit: true });
  });

  it("lets the author of a list kept for someone else see and make claims", () => {
    expect(relationFor({ ...list, for_self: 0 }, "a", false)).toMatchObject({ role: "keeper", seesClaims: true, canClaim: true, canEdit: true });
  });

  it("makes someone a list is shared with a giver", () => {
    expect(relationFor(list, "b", true)).toMatchObject({ role: "giver", seesClaims: true, canClaim: true, canEdit: false, canSuggest: true });
  });

  it("lets anyone else only read, and only while the address is open", () => {
    expect(relationFor(list, null, false)).toMatchObject({ role: "visitor", seesClaims: false, canClaim: false });
    expect(relationFor(list, "stranger", false).role).toBe("visitor");
    expect(relationFor({ ...list, link_access: 0 }, null, false).role).toBe("none");
  });
});

describe("a new account", () => {
  it("starts with a Christmas list of its own that everyone who has joined can see", async () => {
    const seenByBen = await listsFor(w.db, w.ben.id);
    expect(seenByBen.map((l) => l.title).sort()).toEqual(["Ada’s Christmas List", "Ben’s Christmas List", "Cleo’s Christmas List"]);
    expect(seenByBen[0]).toMatchObject({ mine: true, title: "Ben’s Christmas List" });
  });
});

describe("writing a list", () => {
  it("keeps entries in the order written and drops empty ones", async () => {
    await saveEntries(w.db, adas, w.ada.id, "list", [gift("Socks"), gift("   "), note("Nothing too big this year."), gift("A book")]);
    const view = (await buildView(w.db, adas, person(w.ada)))!;
    expect(view.entries.map((e) => [e.kind, e.title || e.body])).toEqual([
      ["gift", "Socks"],
      ["note", "Nothing too big this year."],
      ["gift", "A book"],
    ]);
  });

  it("finds the links written in a description", async () => {
    await saveEntries(w.db, adas, w.ada.id, "list", [gift("Socks", { body: "Like these: https://example.com/socks. Size 10." })]);
    const view = (await buildView(w.db, adas, person(w.ada)))!;
    expect(view.entries[0].links.map((l) => l.url)).toEqual(["https://example.com/socks"]);
  });

  it("refuses changes from anyone but the author", async () => {
    await expect(saveEntries(w.db, adas, w.ben.id, "list", [gift("Mischief")])).rejects.toMatchObject({ status: 403 });
    await expect(renameList(w.db, adas, w.ben.id, "Ben was here")).rejects.toMatchObject({ status: 403 });
    await expect(deleteList(w.db, adas, w.ben.id)).rejects.toMatchObject({ status: 403 });
  });

  it("will not let one person overwrite another's entry by reusing its id", async () => {
    const socks = gift("Socks");
    await saveEntries(w.db, adas, w.ada.id, "list", [socks]);
    const bens = await ownList(w.ben.id);
    await expect(saveEntries(w.db, bens, w.ben.id, "list", [{ ...socks, title: "Hijacked" }])).rejects.toMatchObject({ status: 409 });
    const view = (await buildView(w.db, adas, person(w.ada)))!;
    expect(view.entries[0].title).toBe("Socks");
  });
});

describe("getting things from a list someone wrote for themselves", () => {
  const socks = gift("Socks");
  const books = gift("Some books this year");

  beforeEach(async () => {
    await saveEntries(w.db, adas, w.ada.id, "list", [socks, books]);
    await claimEntry(w.db, socks.id, w.ben.id);
  });

  it("shows other givers who is getting what", async () => {
    const view = (await buildView(w.db, adas, person(w.cleo)))!;
    expect(view.entries[0]).toMatchObject({ getting: [{ name: "Ben" }], mine: false });
    expect(view.entries[1]).toMatchObject({ getting: [], mine: false });
  });

  it("lets several people get the same thing, and lists the viewer first", async () => {
    await claimEntry(w.db, books.id, w.ben.id);
    await claimEntry(w.db, books.id, w.cleo.id);
    const forCleo = (await buildView(w.db, adas, person(w.cleo)))!;
    expect(forCleo.entries[1]).toMatchObject({ getting: [{ name: "Cleo" }, { name: "Ben" }], mine: true });
    const forBen = (await buildView(w.db, adas, person(w.ben)))!;
    expect(forBen.entries[1]).toMatchObject({ getting: [{ name: "Ben" }, { name: "Cleo" }], mine: true });
  });

  it("takes saying so twice as saying so once", async () => {
    await claimEntry(w.db, socks.id, w.ben.id);
    expect((await buildView(w.db, adas, person(w.cleo)))!.entries[0].getting).toHaveLength(1);
  });

  it("never sends any of it to the person the list is for", async () => {
    const view = (await buildView(w.db, adas, person(w.ada)))!;
    expect(view.relation.role).toBe("recipient");
    expect(JSON.stringify(view)).not.toContain("Ben");
    expect(view.entries.every((e) => !("getting" in e) && !("mine" in e))).toBe(true);
  });

  it("never sends any of it to someone who isn't signed in", async () => {
    const view = (await buildView(w.db, adas, null))!;
    expect(view.relation.role).toBe("visitor");
    expect(JSON.stringify(view)).not.toContain("Ben");
  });

  it("stops the recipient from joining in on their own list", async () => {
    await expect(claimEntry(w.db, books.id, w.ada.id)).rejects.toMatchObject({ status: 403 });
  });

  it("lets someone change their mind, without touching anyone else", async () => {
    await claimEntry(w.db, socks.id, w.cleo.id);
    await unclaimEntry(w.db, socks.id, w.ben.id);
    expect((await buildView(w.db, adas, person(w.ben)))!.entries[0]).toMatchObject({ getting: [{ name: "Cleo" }], mine: false });
    await expect(unclaimEntry(w.db, socks.id, w.ben.id)).rejects.toMatchObject({ status: 409 });
  });

  it("does not offer notes for getting", async () => {
    const aside = note("Sizes are UK.");
    await saveEntries(w.db, adas, w.ada.id, "list", [socks, books, aside]);
    await expect(claimEntry(w.db, aside.id, w.ben.id)).rejects.toMatchObject({ status: 400 });
  });

  it("tells someone getting a gift when its wording changes, until they have seen it", async () => {
    await claimEntry(w.db, socks.id, w.cleo.id);
    await saveEntries(w.db, adas, w.ada.id, "list", [{ ...socks, body: "Actually, size 11." }, books]);
    expect((await buildView(w.db, adas, person(w.ben)))!.entries[0]).toMatchObject({ changed: true });
    await acknowledgeChange(w.db, socks.id, w.ben.id);
    expect((await buildView(w.db, adas, person(w.ben)))!.entries[0]).toMatchObject({ changed: false });
    // Each person is told separately.
    expect((await buildView(w.db, adas, person(w.cleo)))!.entries[0]).toMatchObject({ changed: true });
  });

  it("does not count reordering as a change", async () => {
    await saveEntries(w.db, adas, w.ada.id, "list", [books, socks]);
    const view = (await buildView(w.db, adas, person(w.ben)))!;
    expect(view.entries.map((e) => e.title)).toEqual(["Some books this year", "Socks"]);
    expect(view.entries[1]).toMatchObject({ changed: false });
  });
});

describe("taking a gift off a list", () => {
  const socks = gift("Socks");
  const books = gift("Some books this year");
  const jigsaw = gift("A jigsaw");
  const titles = async (viewer: Parameters<typeof person>[0]) => (await buildView(w.db, adas, person(viewer)))!.entries.map((e) => e.title);

  beforeEach(async () => {
    await saveEntries(w.db, adas, w.ada.id, "list", [socks, books, jigsaw]);
    await claimEntry(w.db, books.id, w.ben.id);
    await saveEntries(w.db, adas, w.ada.id, "list", [socks, jigsaw]);
  });

  it("sets it aside for its author, who is told nothing of who was getting it", async () => {
    const view = (await buildView(w.db, adas, person(w.ada)))!;
    expect(view.entries.map((e) => e.title)).toEqual(["Socks", "A jigsaw"]);
    expect(view.removedCount).toBe(1);
    const removed = await removedGifts(w.db, adas, w.ada.id);
    expect(removed.map((g) => g.title)).toEqual(["Some books this year"]);
    expect(JSON.stringify(removed)).not.toContain("Ben");
  });

  it("keeps showing it to the people getting it, marked as removed, and to nobody else", async () => {
    const forBen = (await buildView(w.db, adas, person(w.ben)))!;
    expect(forBen.entries.find((e) => e.title === "Some books this year")).toMatchObject({ removed: true, mine: true });
    expect(forBen.removedCount).toBe(0);
    expect(await titles(w.cleo)).toEqual(["Socks", "A jigsaw"]);
    await expect(claimEntry(w.db, books.id, w.cleo.id)).rejects.toMatchObject({ status: 409 });
  });

  it("puts it back where it was, with whoever was getting it still getting it", async () => {
    await restoreEntry(w.db, adas, w.ada.id, books.id);
    const forBen = (await buildView(w.db, adas, person(w.ben)))!;
    expect(forBen.entries.map((e) => e.title)).toEqual(["Socks", "Some books this year", "A jigsaw"]);
    expect(forBen.entries[1]).toMatchObject({ mine: true });
    expect(forBen.entries[1].removed).toBeUndefined();
    expect((await buildView(w.db, adas, person(w.ada)))!.removedCount).toBe(0);
  });

  it("can still be put back after the person getting it has let it go", async () => {
    await unclaimEntry(w.db, books.id, w.ben.id);
    expect(await titles(w.ben)).toEqual(["Socks", "A jigsaw"]);
    await restoreEntry(w.db, adas, w.ada.id, books.id);
    expect(await titles(w.cleo)).toEqual(["Socks", "Some books this year", "A jigsaw"]);
  });

  it("comes straight back if the author sends it again, which is how undo works", async () => {
    await saveEntries(w.db, adas, w.ada.id, "list", [books, socks, jigsaw]);
    expect(await titles(w.cleo)).toEqual(["Some books this year", "Socks", "A jigsaw"]);
    expect((await buildView(w.db, adas, person(w.ben)))!.entries[0]).toMatchObject({ mine: true });
  });

  it("is only for the author to see and undo", async () => {
    await expect(removedGifts(w.db, adas, w.ben.id)).rejects.toMatchObject({ status: 404 });
    await expect(restoreEntry(w.db, adas, w.ben.id, books.id)).rejects.toMatchObject({ status: 403 });
    await expect(restoreEntry(w.db, adas, w.ada.id, socks.id)).rejects.toMatchObject({ status: 404 });
  });

  it("does not keep notes: a removed note is gone", async () => {
    const aside = note("Nothing too big.");
    await saveEntries(w.db, adas, w.ada.id, "list", [socks, aside, jigsaw]);
    await saveEntries(w.db, adas, w.ada.id, "list", [socks, jigsaw]);
    expect(await removedGifts(w.db, adas, w.ada.id)).toHaveLength(1);
    expect(await w.db.selectFrom("entries").select("id").where("id", "=", aside.id).execute()).toEqual([]);
  });
});

describe("ideas added by others", () => {
  const scarf = gift("A scarf, she mentioned one in October");

  beforeEach(async () => {
    await saveEntries(w.db, adas, w.ada.id, "list", [gift("Socks")]);
    await saveEntries(w.db, adas, w.ben.id, "ideas", [scarf]);
  });

  it("are shown to other givers with who suggested them, and can be got like anything else", async () => {
    await claimEntry(w.db, scarf.id, w.cleo.id);
    const view = (await buildView(w.db, adas, person(w.cleo)))!;
    expect(view.ideas).toHaveLength(1);
    expect(view.ideas[0]).toMatchObject({ suggestedBy: { name: "Ben" }, mine: true });
  });

  it("go from sight when their adder removes them, except for someone else who is getting them", async () => {
    await claimEntry(w.db, scarf.id, w.cleo.id);
    await saveEntries(w.db, adas, w.ben.id, "ideas", []);
    expect((await buildView(w.db, adas, person(w.ben)))!.ideas).toEqual([]);
    expect((await buildView(w.db, adas, person(w.cleo)))!.ideas[0]).toMatchObject({ removed: true, mine: true });
    // It was only being shown for Cleo, and nobody sees it once she lets go.
    // Deleting it is left to the regular clearing-out.
    await unclaimEntry(w.db, scarf.id, w.cleo.id);
    expect((await buildView(w.db, adas, person(w.cleo)))!.ideas).toEqual([]);
    expect(await w.db.selectFrom("entries").select("id").where("id", "=", scarf.id).execute()).toHaveLength(1);
  });

  it("never reach the person the list is for, or a visitor", async () => {
    for (const viewer of [person(w.ada), null]) {
      const view = (await buildView(w.db, adas, viewer))!;
      expect(view.ideas).toEqual([]);
      expect(JSON.stringify(view)).not.toContain("scarf");
    }
    expect(await searchFor(w.db, w.ada.id, "scarf")).toEqual([]);
    await expect(claimEntry(w.db, scarf.id, w.ada.id)).rejects.toMatchObject({ status: 403 });
  });

  it("survive the author saving their list", async () => {
    await saveEntries(w.db, adas, w.ada.id, "list", [gift("Something else entirely")]);
    expect((await buildView(w.db, adas, person(w.cleo)))!.ideas.map((e) => e.title)).toEqual([scarf.title]);
  });

  it("can only be changed by whoever added them", async () => {
    await saveEntries(w.db, adas, w.cleo.id, "ideas", []);
    expect((await buildView(w.db, adas, person(w.cleo)))!.ideas).toHaveLength(1);
    await expect(saveEntries(w.db, adas, w.cleo.id, "ideas", [{ ...scarf, title: "Not a scarf" }])).rejects.toMatchObject({ status: 409 });
    await expect(saveEntries(w.db, adas, w.ada.id, "ideas", [gift("For me")])).rejects.toMatchObject({ status: 403 });
  });

  it("turn up in a giver's search", async () => {
    expect((await searchFor(w.db, w.cleo.id, "scarf")).map((h) => h.list.title)).toEqual(["Ada’s Christmas List"]);
  });
});

describe("a list kept for someone else", () => {
  it("shows its author who is getting what, and lets them join in", async () => {
    const forTheLittleOne = await createList(w.db, w.ada.id, { title: "Xmas for the little one", forSelf: false });
    const blocks = gift("Wooden blocks");
    const bear = gift("A bear");
    await saveEntries(w.db, forTheLittleOne, w.ada.id, "list", [blocks, bear]);
    await claimEntry(w.db, blocks.id, w.ben.id);
    await claimEntry(w.db, bear.id, w.ada.id);
    const view = (await buildView(w.db, forTheLittleOne, person(w.ada)))!;
    expect(view.relation.role).toBe("keeper");
    expect(view.entries.map((e) => e.getting?.map((p) => p.name))).toEqual([["Ben"], ["Ada"]]);
    expect((await buildView(w.db, forTheLittleOne, null))!.entries.every((e) => !("getting" in e))).toBe(true);
  });
});

describe("deleting a list", () => {
  it("takes its entries, removed or not, and who was getting them with it", async () => {
    const socks = gift("Socks");
    await saveEntries(w.db, adas, w.ada.id, "list", [socks]);
    await claimEntry(w.db, socks.id, w.ben.id);
    await deleteList(w.db, adas, w.ada.id);
    expect(await getListBySlug(w.db, adas.slug)).toBeNull();
    expect(await w.db.selectFrom("claims").selectAll().execute()).toEqual([]);
    expect(await w.db.selectFrom("entries").selectAll().execute()).toEqual([]);
  });
});

describe("a list that is full", () => {
  it("takes nothing back until something is taken off it", async () => {
    const spare = gift("One too many");
    const full = Array.from({ length: MAX_ENTRIES - 1 }, (_, i) => gift(`Gift ${i + 1}`));
    await saveEntries(w.db, adas, w.ada.id, "list", [spare, ...full]);
    await saveEntries(w.db, adas, w.ada.id, "list", [...full, gift("The last there is room for")]);
    expect(await isFull(w.db, adas)).toBe(true);
    await expect(restoreEntry(w.db, adas, w.ada.id, spare.id)).rejects.toThrow("full");

    await saveEntries(w.db, adas, w.ada.id, "list", full);
    expect(await isFull(w.db, adas)).toBe(false);
    await restoreEntry(w.db, adas, w.ada.id, spare.id);
    // And what was put back can still be saved with the rest.
    const view = (await buildView(w.db, adas, person(w.ada)))!;
    expect(view.entries).toHaveLength(MAX_ENTRIES);
    await saveEntries(w.db, adas, w.ada.id, "list", view.entries);
  });
});

describe("a gift turned into a note", () => {
  it("counts as taking the gift off the list, so nobody getting it is left stranded", async () => {
    const scarf = gift("A scarf", { body: "Long." });
    const mug = gift("A mug");
    await saveEntries(w.db, adas, w.ada.id, "list", [scarf, mug]);
    await claimEntry(w.db, scarf.id, w.ben.id);

    // What the page sends: the gift left out, and a new note where it stood.
    const asNote = note("A scarf\nLong.");
    expect(await saveEntries(w.db, adas, w.ada.id, "list", [asNote, mug])).toEqual({ removed: 1 });

    const bens = (await buildView(w.db, adas, person(w.ben)))!;
    expect(bens.entries.map((e) => [e.kind, e.title || e.body, e.removed ?? false])).toEqual([
      ["gift", "A scarf", true],
      ["note", "A scarf\nLong.", false],
      ["gift", "A mug", false],
    ]);
    expect(bens.entries[0]).toMatchObject({ mine: true });
    // Someone who wasn't getting it just sees the note.
    expect((await buildView(w.db, adas, person(w.cleo)))!.entries.map((e) => e.kind)).toEqual(["note", "gift"]);

    // And the author finds the gift among the removed ones, to put back with Ben still on it.
    expect((await removedGifts(w.db, adas, w.ada.id)).map((g) => g.title)).toEqual(["A scarf"]);
    await restoreEntry(w.db, adas, w.ada.id, scarf.id);
    const after = (await buildView(w.db, adas, person(w.ben)))!;
    expect(after.entries.find((e) => e.id === scarf.id)).toMatchObject({ kind: "gift", mine: true });
    expect(after.entries.find((e) => e.id === scarf.id)!.removed).toBeUndefined();
  });

  it("is refused if a gift is sent again as a note under its own name", async () => {
    const scarf = gift("A scarf");
    await saveEntries(w.db, adas, w.ada.id, "list", [scarf]);
    await claimEntry(w.db, scarf.id, w.ben.id);
    await expect(saveEntries(w.db, adas, w.ada.id, "list", [{ ...scarf, kind: "note", title: "", body: "A scarf" }])).rejects.toMatchObject({ status: 409 });
    expect((await buildView(w.db, adas, person(w.ben)))!.entries[0]).toMatchObject({ kind: "gift", mine: true });
  });

  it("can still be turned back the other way, a note into a gift, where it stands", async () => {
    const words = note("Slippers\nSize 9.");
    await saveEntries(w.db, adas, w.ada.id, "list", [words]);
    await saveEntries(w.db, adas, w.ada.id, "list", [{ ...words, kind: "gift", title: "Slippers", body: "Size 9." }]);
    expect((await buildView(w.db, adas, person(w.ben)))!.entries[0]).toMatchObject({ id: words.id, kind: "gift", title: "Slippers" });
  });
});
