import { sql } from "kysely";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openMemory } from "@/server/db";
import { migrate } from "@/server/db/migrate";
import type { Db } from "@/server/db/types";
import { fetchPreview, previewsFor, readPage } from "@/server/links";
import { DAY, MINUTE, sha256 } from "@/server/util";
import { emptyDb } from "./helpers";

const LINK = "https://shop.example.test/a-thing";
const START = Date.UTC(2026, 11, 1, 9, 0, 0);

let db: Db;
/** How many times the page has been looked at. */
let looks: number;
/** What the page gives when it is looked at. */
let page: () => { title: string | null; site: string | null; image: string | null };

const nothing = () => ({ title: null, site: null, image: null });
const something = () => ({ title: "A thing, in blue", site: "Example Shop", image: null });
const down = () => {
  throw new Error("no answer");
};

const ask = () =>
  fetchPreview(db, LINK, {
    pause: 0,
    look: async () => {
      looks += 1;
      return page();
    },
  });

/** Moves the clock on, then asks. Returns how many more times the page was looked at. */
async function askAfter(wait: number): Promise<number> {
  vi.setSystemTime(Date.now() + wait);
  const before = looks;
  await ask();
  return looks - before;
}

const shown = async () => (await previewsFor(db, [LINK])).get(LINK)!;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(START);
  ({ db } = await emptyDb());
  looks = 0;
  page = something;
});

afterEach(() => {
  vi.useRealTimers();
});

describe("looking at the page behind a link", () => {
  it("remembers what a page gave, and leaves it alone for a month", async () => {
    expect(await ask()).toMatchObject({ title: "A thing, in blue", site: "Example Shop", fetched: true });
    expect(looks).toBe(1);
    expect(await askAfter(29 * DAY)).toBe(0);
    expect(await askAfter(2 * DAY)).toBe(1);
  });

  it("says a link nobody has looked at has yet to be looked at", async () => {
    expect(await shown()).toMatchObject({ title: null, fetched: false });
  });
});

describe("reading what a page says about itself", () => {
  const page = (head: string, body = "") => `<html><head>${head}</head><body>${body}</body></html>`;
  // Shaped like the main picture on one of Amazon's product pages.
  const ownPicture = (src: string) =>
    `<img alt="A &amp;quot;thing&amp;quot;" src="${src}" data-old-hires="https://pictures.example.test/I/abc._AC_SL1500_.jpg" onload="if(this.width/this.height &gt; 1.0){}" class="a-dynamic-image" id="landingImage" data-a-dynamic-image="{&quot;https://pictures.example.test/I/abc._AC_SX342_.jpg&quot;:[406,342]}" style="max-width:679px"/>`;
  const small = "https://pictures.example.test/I/abc._AC_SX300_.jpg";

  it("takes the title, site and picture a page offers", () => {
    const html = page(`<title>Plain title</title><meta property="og:title" content="A thing &amp; more"><meta property="og:site_name" content="Example Shop"><meta property="og:image" content="/pictures/thing.jpg">`);
    expect(readPage(html, "https://shop.example.test/a/thing")).toEqual({ title: "A thing & more", site: "Example Shop", image: "https://shop.example.test/pictures/thing.jpg" });
  });

  it("makes do with the page's own title, and no picture, when nothing is offered", () => {
    expect(readPage(page("<title> Plain   title </title>"), LINK)).toEqual({ title: "Plain title", site: null, image: null });
  });

  it("finds Amazon's picture in the page itself, as Amazon offers none", () => {
    const html = page("<title>A thing : Amazon.co.uk</title>", ownPicture(small));
    expect(readPage(html, "https://www.amazon.co.uk/dp/B000000000/").image).toBe(small);
    expect(readPage(html, "https://www.amazon.com/dp/B000000000/").image).toBe(small);
  });

  it("takes the large one if the small one is only a placeholder", () => {
    const html = page("<title>A thing</title>", ownPicture("data:image/gif;base64,R0lGODlhAQABAAAAACw="));
    expect(readPage(html, "https://www.amazon.co.uk/dp/B000000000/").image).toBe("https://pictures.example.test/I/abc._AC_SL1500_.jpg");
  });

  it("does not go looking in other sites' pages", () => {
    const html = page("<title>A thing</title>", ownPicture(small));
    expect(readPage(html, LINK).image).toBeNull();
    expect(readPage(html, "https://notamazon.co.uk/thing").image).toBeNull();
  });
});

describe("a page that gives nothing", () => {
  beforeEach(() => {
    page = nothing;
  });

  it("is tried a second time at once", async () => {
    expect(await ask()).toMatchObject({ title: null, fetched: true });
    expect(looks).toBe(2);
  });

  it("is then tried after half an hour, after a day, and daily for five days more", async () => {
    await ask();
    expect(await askAfter(29 * MINUTE)).toBe(0);
    expect(await askAfter(2 * MINUTE)).toBe(1);
    for (let day = 0; day < 6; day++) {
      expect(await askAfter(DAY - MINUTE)).toBe(0);
      expect(await askAfter(2 * MINUTE)).toBe(1);
    }
    expect(looks).toBe(9);
  });

  it("is left alone for a month once those are used up", async () => {
    await ask();
    await askAfter(31 * MINUTE);
    for (let day = 0; day < 6; day++) await askAfter(DAY + MINUTE);
    expect(looks).toBe(9);
    expect(await askAfter(29 * DAY)).toBe(0);
    expect((await shown()).fetched).toBe(true);
    expect(await askAfter(2 * DAY)).toBe(1);
  });

  it("is shown as waiting to be looked at only when another try is due", async () => {
    await ask();
    expect((await shown()).fetched).toBe(true);
    vi.setSystemTime(Date.now() + 31 * MINUTE);
    expect((await shown()).fetched).toBe(false);
    await ask();
    expect((await shown()).fetched).toBe(true);
  });

  it("counts a page that cannot be reached the same way", async () => {
    page = down;
    expect(await ask()).toMatchObject({ title: null, fetched: true });
    expect(looks).toBe(2);
  });

  it("gets its card as soon as a try works, and starts afresh if it fails again", async () => {
    await ask();
    page = something;
    expect(await askAfter(31 * MINUTE)).toBe(1);
    expect(await shown()).toMatchObject({ title: "A thing, in blue", fetched: true });
    page = nothing;
    // A month on, the good answer is stale; the failure that follows is the first of a new run.
    expect(await askAfter(31 * DAY)).toBe(2);
    expect(await askAfter(31 * MINUTE)).toBe(1);
  });

  it("is tried at once if it failed before tries were counted", async () => {
    await db.insertInto("link_previews").values({ id: sha256(LINK), url: LINK, ...nothing(), tries: 0, fetched_at: START - DAY }).execute();
    expect((await shown()).fetched).toBe(false);
    await ask();
    expect(looks).toBe(2);
    expect(await askAfter(29 * MINUTE)).toBe(0);
  });
});

// Changes a table's columns, which the tables shared by a MySQL test run are not there for.
describe.skipIf(process.env.TEST_DATABASE === "mysql")("a database from before tries were counted", () => {
  const before = async () => {
    const handle = await openMemory();
    await sql`alter table link_previews drop column tries`.execute(handle.db);
    await handle.db.updateTable("meta").set({ v: "1" }).where("k", "=", "schema").execute();
    await sql`insert into link_previews (id, url, title, fetched_at) values (${sha256(LINK)}, ${LINK}, ${"A thing, in blue"}, ${START})`.execute(handle.db);
    return handle;
  };
  const step = async (d: Db) => (await d.selectFrom("meta").select("v").where("k", "=", "schema").executeTakeFirstOrThrow()).v;

  it("gains the count, and keeps what it knew", async () => {
    const old = await before();
    await migrate(old.db, old.dialect);
    expect(await old.db.selectFrom("link_previews").select(["title", "tries"]).executeTakeFirstOrThrow()).toEqual({ title: "A thing, in blue", tries: 0 });
    expect(await step(old.db)).toBe("3");
  });

  it("forgets what Amazon gave without a picture, so that it is looked at again", async () => {
    const old = await before();
    const amazon = "https://www.amazon.co.uk/dp/B000000000/";
    await sql`insert into link_previews (id, url, title, fetched_at) values (${sha256(amazon)}, ${amazon}, ${"A thing : Amazon.co.uk"}, ${START})`.execute(old.db);
    await migrate(old.db, old.dialect);
    vi.setSystemTime(START + DAY);
    const now = await previewsFor(old.db, [LINK, amazon]);
    expect(now.get(LINK)).toMatchObject({ title: "A thing, in blue", fetched: true });
    expect(now.get(amazon)).toMatchObject({ title: null, fetched: false });
  });

  it("is not upset if the count was added a moment ago by another server", async () => {
    const old = await before();
    await migrate(old.db, old.dialect);
    await old.db.updateTable("meta").set({ v: "1" }).where("k", "=", "schema").execute();
    await migrate(old.db, old.dialect);
    expect(await step(old.db)).toBe("3");
  });
});
