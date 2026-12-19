import { beforeEach, describe, expect, it } from "vitest";
import { relationFor } from "@/server/access";
import { acknowledgeChange, claimEntry, unclaimEntry } from "@/server/claims";
import { buildView, createList, deleteList, getListBySlug, listsFor, renameList, saveEntries, searchFor, type ListRow } from "@/server/lists";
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

describe("claiming on a list someone wrote for themselves", () => {
  const socks = gift("Socks");
  const book = gift("A book");

  beforeEach(async () => {
    await saveEntries(w.db, adas, w.ada.id, "list", [socks, book]);
    await claimEntry(w.db, socks.id, w.ben.id);
  });

  it("shows the claim to other givers", async () => {
    const view = (await buildView(w.db, adas, person(w.cleo)))!;
    expect(view.entries[0].claim).toMatchObject({ by: { name: "Ben" }, mine: false });
    expect(view.entries[1].claim).toBeNull();
  });

  it("never sends the claim to the person the list is for", async () => {
    const view = (await buildView(w.db, adas, person(w.ada)))!;
    expect(view.relation.role).toBe("recipient");
    expect(JSON.stringify(view)).not.toContain("Ben");
    expect(view.entries.every((e) => !("claim" in e))).toBe(true);
  });

  it("never sends the claim to someone who isn't signed in", async () => {
    const view = (await buildView(w.db, adas, null))!;
    expect(view.relation.role).toBe("visitor");
    expect(JSON.stringify(view)).not.toContain("Ben");
  });

  it("stops the recipient claiming from their own list", async () => {
    await expect(claimEntry(w.db, book.id, w.ada.id)).rejects.toMatchObject({ status: 403 });
  });

  it("gives a gift to whoever claims it first and tells the other who that was", async () => {
    await expect(claimEntry(w.db, socks.id, w.cleo.id)).rejects.toMatchObject({ status: 409, message: "Ben got there first." });
  });

  it("only lets the claimer give it back", async () => {
    await expect(unclaimEntry(w.db, socks.id, w.cleo.id)).rejects.toMatchObject({ status: 409 });
    await unclaimEntry(w.db, socks.id, w.ben.id);
    await claimEntry(w.db, socks.id, w.cleo.id);
    const view = (await buildView(w.db, adas, person(w.ben)))!;
    expect(view.entries[0].claim).toMatchObject({ by: { name: "Cleo" } });
  });

  it("does not let notes be claimed", async () => {
    const aside = note("Sizes are UK.");
    await saveEntries(w.db, adas, w.ada.id, "list", [socks, book, aside]);
    await expect(claimEntry(w.db, aside.id, w.ben.id)).rejects.toMatchObject({ status: 400 });
  });

  it("tells the claimer when the gift's wording changes, until they have seen it", async () => {
    await saveEntries(w.db, adas, w.ada.id, "list", [{ ...socks, body: "Actually, size 11." }, book]);
    expect((await buildView(w.db, adas, person(w.ben)))!.entries[0].claim).toMatchObject({ changed: true });
    expect((await buildView(w.db, adas, person(w.cleo)))!.entries[0].claim).toMatchObject({ changed: false });
    await acknowledgeChange(w.db, socks.id, w.ben.id);
    expect((await buildView(w.db, adas, person(w.ben)))!.entries[0].claim).toMatchObject({ changed: false });
  });

  it("does not count reordering as a change", async () => {
    await saveEntries(w.db, adas, w.ada.id, "list", [book, socks]);
    const view = (await buildView(w.db, adas, person(w.ben)))!;
    expect(view.entries.map((e) => e.title)).toEqual(["A book", "Socks"]);
    expect(view.entries[1].claim).toMatchObject({ changed: false });
  });

  it("keeps a removed gift for its claimer alone, and lets them let go of it", async () => {
    await saveEntries(w.db, adas, w.ada.id, "list", [book]);
    expect((await buildView(w.db, adas, person(w.ada)))!.entries.map((e) => e.title)).toEqual(["A book"]);
    expect((await buildView(w.db, adas, person(w.cleo)))!.entries.map((e) => e.title)).toEqual(["A book"]);
    const forBen = (await buildView(w.db, adas, person(w.ben)))!;
    expect(forBen.entries.find((e) => e.title === "Socks")).toMatchObject({ removed: true, claim: { mine: true } });
    await expect(claimEntry(w.db, socks.id, w.cleo.id)).rejects.toMatchObject({ status: 409 });
    await unclaimEntry(w.db, socks.id, w.ben.id);
    expect((await buildView(w.db, adas, person(w.ben)))!.entries.map((e) => e.title)).toEqual(["A book"]);
  });

  it("simply deletes a removed gift nobody had claimed", async () => {
    await saveEntries(w.db, adas, w.ada.id, "list", [socks]);
    expect((await buildView(w.db, adas, person(w.ben)))!.entries.map((e) => e.title)).toEqual(["Socks"]);
  });
});

describe("ideas added by others", () => {
  const scarf = gift("A scarf, she mentioned one in October");

  beforeEach(async () => {
    await saveEntries(w.db, adas, w.ada.id, "list", [gift("Socks")]);
    await saveEntries(w.db, adas, w.ben.id, "ideas", [scarf]);
  });

  it("are shown to other givers with who suggested them, and can be claimed", async () => {
    await claimEntry(w.db, scarf.id, w.cleo.id);
    const view = (await buildView(w.db, adas, person(w.cleo)))!;
    expect(view.ideas).toHaveLength(1);
    expect(view.ideas[0]).toMatchObject({ suggestedBy: { name: "Ben" }, claim: { mine: true } });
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
  it("shows claims to its author and lets them claim", async () => {
    const forTheLittleOne = await createList(w.db, w.ada.id, { title: "Xmas for the little one", forSelf: false });
    const blocks = gift("Wooden blocks");
    const bear = gift("A bear");
    await saveEntries(w.db, forTheLittleOne, w.ada.id, "list", [blocks, bear]);
    await claimEntry(w.db, blocks.id, w.ben.id);
    await claimEntry(w.db, bear.id, w.ada.id);
    const view = (await buildView(w.db, forTheLittleOne, person(w.ada)))!;
    expect(view.relation.role).toBe("keeper");
    expect(view.entries.map((e) => e.claim?.by.name)).toEqual(["Ben", "Ada"]);
    expect((await buildView(w.db, forTheLittleOne, null))!.entries.every((e) => !("claim" in e))).toBe(true);
  });
});

describe("deleting a list", () => {
  it("takes its entries and claims with it", async () => {
    const socks = gift("Socks");
    await saveEntries(w.db, adas, w.ada.id, "list", [socks]);
    await claimEntry(w.db, socks.id, w.ben.id);
    await deleteList(w.db, adas, w.ada.id);
    expect(await getListBySlug(w.db, adas.slug)).toBeNull();
    expect(await w.db.selectFrom("claims").selectAll().execute()).toEqual([]);
    expect(await w.db.selectFrom("entries").selectAll().execute()).toEqual([]);
  });
});
