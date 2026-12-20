import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { say } from "@/server/chat";
import { claimEntry, unclaimEntry } from "@/server/claims";
import { buildView, getListBySlug, listsFor, REMOVED_IDEA_KEPT_FOR, saveEntries, type ListRow } from "@/server/lists";
import { clearOut, holdsSecret } from "@/server/upkeep";
import { gift, person, world, type World } from "./helpers";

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
