import { deflateSync } from "node:zlib";
import { beforeEach, describe, expect, it } from "vitest";
import { say } from "@/server/chat";
import { claimEntry } from "@/server/claims";
import { saveImage } from "@/server/images";
import { createList, getListBySlug, listsFor, paperList, saveEntries, type ListRow } from "@/server/lists";
import { typeface } from "@/server/pdf/fonts";
import { listPdf } from "@/server/pdf/listPdf";
import { printable, wordsAndLinks } from "@/server/pdf/text";
import { gift, note, world, type World } from "./helpers";

let w: World;
let adas: ListRow;

beforeEach(async () => {
  w = await world();
  const mine = (await listsFor(w.db, w.ada.id)).find((l) => l.mine)!;
  adas = (await getListBySlug(w.db, mine.slug))!;
});

describe("text a PDF can print", () => {
  // Stands in for the typeface: plain letters, digits and common punctuation.
  const plain = (codePoint: number) => codePoint >= 0x20 && codePoint < 0x7f;
  const print = (text: string) => printable(text, plain);

  it("leaves out emoji without leaving a gap behind", () => {
    expect(print("I love 🧦 socks")).toBe("I love socks");
    expect(print("Any colour. 🧦")).toBe("Any colour.");
    expect(print("🎁 A surprise")).toBe("A surprise");
    expect(print("Thanks 🎉!")).toBe("Thanks!");
  });

  it("takes an emoji built from several parts as one", () => {
    expect(print("Well done 👍🏽 all")).toBe("Well done all");
    expect(print("From 🇬🇧 with love")).toBe("From with love");
    expect(print("The 👨‍👩‍👧 lot")).toBe("The lot");
    expect(print("Press 1️⃣ now")).toBe("Press now");
  });

  it("keeps digits and signs that only look like emoji when dressed up", () => {
    expect(print("Size 10, 2 pairs # 3")).toBe("Size 10, 2 pairs # 3");
  });

  it("leaves out anything else the typeface lacks", () => {
    expect(print("Up → down")).toBe("Up down");
    expect(print("αβγ")).toBe("");
  });

  it("keeps paragraphs as they were written", () => {
    expect(print("One.\n\nTwo 🙂\nThree.")).toBe("One.\n\nTwo\nThree.");
  });

  it("lifts web addresses out before leaving anything out, so they still lead where they did", () => {
    const address = "https://ja.wikipedia.org/wiki/%E6%97%A5%E6%9C%AC";
    expect(wordsAndLinks("See https://ja.wikipedia.org/wiki/日本 for more 🙂.", plain)).toEqual(["See ", { url: address, host: "ja.wikipedia.org" }, " for more."]);
    expect(wordsAndLinks("https://example.com/a and https://example.org/b", plain)).toEqual([
      { url: "https://example.com/a", host: "example.com" },
      " and ",
      { url: "https://example.org/b", host: "example.org" },
    ]);
    expect(wordsAndLinks("Nothing to follow here 🎁", plain)).toEqual(["Nothing to follow here"]);
    expect(wordsAndLinks("🎁", plain)).toEqual([]);
  });

  it("knows what the real typeface holds", () => {
    const { canPrint } = typeface();
    for (const ch of "Zoë’s café – Łódź, Dvořák ½ £ € “quoted” …") expect(canPrint(ch.codePointAt(0)!), ch).toBe(true);
    for (const ch of "→α日🧦") expect(canPrint(ch.codePointAt(0)!), ch).toBe(false);
  });
});

describe("a list as it goes on paper", () => {
  it("is the list’s own gifts and notes, the same for whoever asks", async () => {
    const scarf = gift("A scarf", { body: "Long." });
    const mug = gift("A mug");
    const gone = gift("A jigsaw");
    await saveEntries(w.db, adas, w.ada.id, "list", [note("Small things, please."), scarf, mug, gone]);
    await saveEntries(w.db, adas, w.ada.id, "list", [note("Small things, please."), scarf, mug]);
    await claimEntry(w.db, scarf.id, w.ben.id);
    await say(w.db, scarf.id, w.ben.id, "I have this one covered.");
    await saveEntries(w.db, adas, w.cleo.id, "ideas", [gift("A surprise washbag")]);

    const asGiver = await paperList(w.db, adas, w.ben.id);
    expect(asGiver).toMatchObject({ title: adas.title, author: "Ada", forSelf: true });
    expect(asGiver!.entries.map((e) => e.title || e.body)).toEqual(["Small things, please.", "A scarf", "A mug"]);
    // Nothing about who is getting what, in any field.
    const written = JSON.stringify(asGiver);
    for (const secret of ["Ben", "Cleo", "washbag", "covered", "jigsaw"]) expect(written).not.toContain(secret);

    expect(await paperList(w.db, adas, w.ada.id)).toEqual(asGiver);
    expect(await paperList(w.db, adas, null)).toEqual(asGiver);
  });

  it("is not there for someone who may not read the list", async () => {
    await w.db.updateTable("lists").set({ link_access: 0 }).where("id", "=", adas.id).execute();
    const closed = (await getListBySlug(w.db, adas.slug))!;
    expect(await paperList(w.db, closed, null)).toBeNull();
  });

  it("says when a list is kept for someone else", async () => {
    const kept = await createList(w.db, w.ada.id, { title: "For the little one", forSelf: false });
    expect(await paperList(w.db, kept, w.ben.id)).toMatchObject({ forSelf: false, author: "Ada" });
  });
});

describe("a list as a PDF", () => {
  const pages = (pdf: Buffer) => pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length ?? 0;

  /** A small plain PNG, to stand in for a photo. */
  function png(width: number, height: number): Uint8Array {
    const raw = Buffer.alloc((width * 3 + 1) * height, 0x99);
    for (let y = 0; y < height; y++) raw[y * (width * 3 + 1)] = 0;
    const chunk = (type: string, data: Buffer) => {
      const body = Buffer.concat([Buffer.from(type), data]);
      const out = Buffer.alloc(body.length + 8);
      out.writeUInt32BE(data.length, 0);
      body.copy(out, 4);
      out.writeUInt32BE(crc(body), body.length + 4);
      return out;
    };
    const head = Buffer.alloc(13);
    head.writeUInt32BE(width, 0);
    head.writeUInt32BE(height, 4);
    head[8] = 8;
    head[9] = 2;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
  }
  function crc(bytes: Buffer): number {
    let c = ~0;
    for (const b of bytes) {
      c ^= b;
      for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    }
    return ~c >>> 0;
  }

  it("makes a file from a list with a picture, links, notes and emoji", async () => {
    const picture = await saveImage(w.db, w.ada.id, png(40, 60));
    await saveEntries(w.db, adas, w.ada.id, "list", [
      gift("A coffee set ☕", { body: "A dripper and a jug.\nhttps://www.example.com/coffee", image: picture }),
      note("Small things, please. 🙂\n\nNothing that needs dusting."),
      gift("🎁"),
      gift("Somebody else’s picture", { image: "https://www.example.com/remote.jpg" }),
    ]);
    const pdf = await listPdf(w.db, (await paperList(w.db, adas, null))!);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pages(pdf)).toBe(1);
  });

  it("runs on to more pages when the list is long", async () => {
    await saveEntries(w.db, adas, w.ada.id, "list", Array.from({ length: 40 }, (_, i) => gift(`Gift number ${i + 1}`, { body: "With a line of description." })));
    const pdf = await listPdf(w.db, (await paperList(w.db, adas, null))!);
    expect(pages(pdf)).toBeGreaterThan(1);
  });

  it("lets a gift of many short lines run on, rather than off the page", async () => {
    // Few characters, but a hundred lines: more than two pages' worth, and
    // only three pages if every line of it is given room.
    const lines = Array.from({ length: 100 }, (_, i) => `Option ${i}`).join("\n");
    await saveEntries(w.db, adas, w.ada.id, "list", [gift("Any one of these", { body: lines })]);
    const pdf = await listPdf(w.db, (await paperList(w.db, adas, null))!);
    expect(pages(pdf)).toBe(3);
  });

  it("keeps an address whole when it has letters the typeface lacks", async () => {
    await saveEntries(w.db, adas, w.ada.id, "list", [gift("A guide book", { body: "This one: https://ja.wikipedia.org/wiki/日本 or similar." })]);
    const pdf = (await listPdf(w.db, (await paperList(w.db, adas, null))!)).toString("latin1");
    // Once among the words and once in the line beneath them.
    expect(pdf.match(/wiki\/%E6%97%A5%E6%9C%AC/g)).toHaveLength(2);
  });

  it("still makes a file when the author’s name cannot be printed", async () => {
    const paper = (await paperList(w.db, adas, null))!;
    const pdf = await listPdf(w.db, { ...paper, author: "日本" });
    expect(pages(pdf)).toBe(1);
  });

  it("copes with a gift too long for one page", async () => {
    await saveEntries(w.db, adas, w.ada.id, "list", [gift("A long story", { body: "All work and no play makes a dull list. ".repeat(125).trim() })]);
    const pdf = await listPdf(w.db, (await paperList(w.db, adas, null))!);
    expect(pages(pdf)).toBe(2);
  });
});
