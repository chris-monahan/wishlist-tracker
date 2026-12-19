// Fills an empty local database with a made-up family, so there is something
// to look at. Run it with `npm run seed`. It will not touch a MySQL database
// or one that already has people in it.

import { randomId } from "@/lib/text";
import { COFFEE_SVG, LAMP_SVG } from "@/lib/samples";
import type { EntryDraft } from "@/lib/types";
import { currentInvite, joinWithInvite, needsSetup, setUp } from "@/server/auth";
import { say } from "@/server/chat";
import { claimEntry } from "@/server/claims";
import { getHandle } from "@/server/db";
import { createList, getListBySlug, listsFor, saveEntries } from "@/server/lists";
import { newId, now, sha256 } from "@/server/util";

// Sample sign-in details, for a database that only exists on your own machine.
const PASSWORD = "mince pies at noon";
const PEOPLE = [
  { name: "Chris", email: "chris@example.test" },
  { name: "Claude", email: "claude@example.test" },
  { name: "Sandra", email: "sandra@example.test" },
];

const gift = (title: string, body = "", image: string | null = null): EntryDraft => ({ id: randomId(), kind: "gift", title, body, image });
const note = (body: string): EntryDraft => ({ id: randomId(), kind: "note", title: "", body, image: null });

async function main() {
  if (process.env.DATABASE_URL) throw new Error("Sample content is only for a local database. Unset DATABASE_URL first.");
  const { db } = await getHandle();
  if (!(await needsSetup(db))) throw new Error("This database already has people in it. Delete the .data folder to start again.");

  const chris = await setUp(db, { ...PEOPLE[0], password: PASSWORD });
  const invite = (await currentInvite(db))!;
  const claude = await joinWithInvite(db, invite, { ...PEOPLE[1], password: PASSWORD });
  const sandra = await joinWithInvite(db, invite, { ...PEOPLE[2], password: PASSWORD });
  const firstList = async (userId: string) => (await getListBySlug(db, (await listsFor(db, userId)).find((l) => l.mine)!.slug))!;

  // Drawings stand in for photos. Real pictures arrive through the page and are checked there.
  const picture = async (svg: string) => {
    const id = newId();
    await db.insertInto("images").values({ id, mime: "image/svg+xml", bytes: new TextEncoder().encode(svg), owner_id: chris.id, created_at: now() }).execute();
    return `/img/${id}`;
  };
  const coffee = await picture(COFFEE_SVG);
  const lamp = await picture(LAMP_SVG);

  // What the app would have found by looking at each linked page.
  const preview = (url: string, title: string | null, site: string | null, image: string | null) =>
    db.insertInto("link_previews").values({ id: sha256(url), url, title, site, image, fetched_at: now() }).execute();
  await preview("https://www.example.com/socks/merino-hiker", "Merino hiker socks, three pairs", "Example Outdoors", coffee);
  await preview("https://www.example.org/outdoor/socks", "Walking socks | Example Wool Co.", null, null);
  await preview("https://www.example.net/lighting/desk-lamp", "The classic desk lamp in racing green", "Example Lighting", lamp);
  await preview("https://www.example.com/books/maps", null, null, null);

  const knife = gift("A proper chef’s knife", "My current one struggles with warm butter. About 20cm, nothing fancy. I’d rather have one decent knife than a block of mediocre ones.");
  const socks = gift("Wool walking socks", "Size 10. You can never have enough. Any colour that isn’t white.\nhttps://www.example.com/socks/merino-hiker\nhttps://www.example.org/outdoor/socks");
  const books = gift("Some books this year", "Surprise me. I like history, science fiction, and anything with a map in the front. https://www.example.com/books/maps");
  const jigsaw = gift("A jigsaw for the table");
  const rest = [
    note("Small things are best this year. We’re short on cupboards.\n\nAnd nothing that needs dusting, please."),
    gift("Pour-over coffee set", "A dripper and a glass jug. I already have a grinder and far too many mugs.", coffee),
    socks,
    books,
    gift("More board games", "Ones that work with two players."),
    gift("This lamp", "https://www.example.net/lighting/desk-lamp", lamp),
  ];
  const chrisList = await firstList(chris.id);
  await saveEntries(db, chrisList, chris.id, "list", [knife, ...rest, jigsaw]);
  // Taken off again, to show where removed gifts wait to be put back.
  await saveEntries(db, chrisList, chris.id, "list", [knife, ...rest]);
  await claimEntry(db, knife.id, claude.id);
  // Several people can be getting the same thing, and can sort it out between them.
  await claimEntry(db, books.id, claude.id);
  await say(db, books.id, claude.id, "I’ll get the new one about the history of maps.");
  await claimEntry(db, books.id, sandra.id);
  await say(db, books.id, sandra.id, "Then I’ll go for fiction. Has he read any Le Guin?");
  await say(db, books.id, claude.id, "Don’t think so. Good shout.");
  await saveEntries(db, chrisList, sandra.id, "ideas", [gift("A new washbag", "His has a hole in it and he’ll never replace it himself.")]);

  const scarf = gift("A long scarf", "Something warm for the walk to the station.");
  const tea = gift("Loose-leaf tea");
  const mug = gift("A mug that keeps things hot");
  const claudeList = await firstList(claude.id);
  await saveEntries(db, claudeList, claude.id, "list", [scarf, tea, mug, gift("A desk plant that is hard to kill")]);
  await claimEntry(db, scarf.id, chris.id);
  await claimEntry(db, mug.id, chris.id);
  await claimEntry(db, tea.id, sandra.id);
  // Changed and removed after being claimed, to show how a claimer is told.
  await saveEntries(db, claudeList, claude.id, "list", [{ ...scarf, body: "Something warm for the walk to the station. Not itchy, please!" }, tea, gift("A desk plant that is hard to kill")]);

  await saveEntries(db, await firstList(sandra.id), sandra.id, "list", [gift("Gardening gloves", "Medium. The leather kind."), gift("A day out somewhere", "No more things, really. Take me for lunch.")]);
  const blocks = gift("Wooden blocks", "The plain kind, without letters.");
  const little = await createList(db, sandra.id, { title: "Xmas for the little one", forSelf: false });
  await saveEntries(db, little, sandra.id, "list", [note("She’s two and a half. Clothes are age 3–4."), blocks, gift("Wellies", "Size 7, any bright colour."), gift("Picture books")]);
  await claimEntry(db, blocks.id, chris.id);

  console.log(`Made ${PEOPLE.length} people: ${PEOPLE.map((p) => p.email).join(", ")}.`);
  console.log("They share one sample password, written near the top of scripts/seed.ts.");
  await db.destroy();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
