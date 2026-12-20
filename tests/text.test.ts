import { describe, expect, it } from "vitest";
import { webAddress } from "@/lib/build";
import { runFrom } from "@/lib/runs";
import { decorationsAreUp } from "@/lib/season";
import { asTextSize } from "@/lib/textSize";
import { defaultListTitle, extractLinks, hostOf, initials, pathOf, savedWhen, slugify } from "@/lib/text";

describe("links in free text", () => {
  it("are found in order, without the punctuation around them", () => {
    const text = "Either https://example.com/a, or (https://example.org/b). Not http://localhost/x though.";
    expect(extractLinks(text)).toEqual(["https://example.com/a", "https://example.org/b"]);
  });

  it("keep a bracket that belongs to the address", () => {
    expect(extractLinks("See https://en.wikipedia.org/wiki/Fraunces_(typeface)")).toEqual(["https://en.wikipedia.org/wiki/Fraunces_(typeface)"]);
  });

  it("are not repeated", () => {
    expect(extractLinks("https://example.com/a and again https://example.com/a")).toHaveLength(1);
  });
});

describe("an address shown in place of a title", () => {
  it("is the site, then everything after it", () => {
    const url = "https://www.example.com/boardgame/65244/forbidden-island?from=search#buy";
    expect(hostOf(url)).toBe("example.com");
    expect(pathOf(url)).toBe("/boardgame/65244/forbidden-island?from=search#buy");
  });

  it("is the site alone for a front page", () => {
    expect(pathOf("https://www.example.com/")).toBe("");
    expect(pathOf("https://www.example.com")).toBe("");
  });

  it("reads as it was written, not as it is sent", () => {
    expect(pathOf("https://example.com/caf%C3%A9/menu")).toBe("/café/menu");
    expect(pathOf("https://example.com/100%/off")).toBe("/100%/off");
  });
});

describe("the link on the version line", () => {
  it("is the address in the setting", () => {
    expect(webAddress("https://github.com/someone/wishlist-tracker")).toBe("https://github.com/someone/wishlist-tracker");
    expect(webAddress("  https://example.com/code  ")).toBe("https://example.com/code");
  });

  it("is left off when the setting is missing or is not a web address", () => {
    expect(webAddress(undefined)).toBeNull();
    expect(webAddress("")).toBeNull();
    expect(webAddress("github.com/someone/wishlist-tracker")).toBeNull();
    expect(webAddress("javascript:alert(1)")).toBeNull();
  });
});

describe("saying when a list was last saved", () => {
  const now = new Date(2026, 11, 20, 18, 45).getTime();

  it("gives the time if it was today", () => {
    expect(savedWhen(new Date(2026, 11, 20, 18, 42).getTime(), now)).toBe("at 18:42");
    expect(savedWhen(new Date(2026, 11, 20, 0, 5).getTime(), now)).toBe("at 00:05");
  });

  it("gives the day if it was not", () => {
    expect(savedWhen(new Date(2026, 11, 19, 23, 59).getTime(), now)).toBe("on 19 Dec");
    expect(savedWhen(new Date(2025, 11, 20, 18, 42).getTime(), now)).toBe("on 20 Dec 2025");
  });
});

describe("counting notes hidden in a row", () => {
  const kinds = ["note", "gift", "note", "note", "note", "gift", "note"];
  const count = (index: number) => runFrom(kinds, index, (kind) => kind === "note");

  it("counts a run where it starts", () => {
    expect(count(0)).toBe(1);
    expect(count(2)).toBe(3);
    expect(count(6)).toBe(1);
  });

  it("counts nothing further into a run, or at a gift", () => {
    expect(count(3)).toBe(0);
    expect(count(4)).toBe(0);
    expect(count(1)).toBe(0);
  });
});

describe("the Christmas decorations", () => {
  const at = (when: string) => decorationsAreUp(new Date(when));

  it("go up on the first of December", () => {
    expect(at("2026-11-30T23:59:00Z")).toBe(false);
    expect(at("2026-12-01T00:00:00Z")).toBe(true);
    expect(at("2026-12-20T12:00:00Z")).toBe(true);
  });

  it("are still up on the 27th, and come down on the 28th", () => {
    expect(at("2026-12-27T23:59:00Z")).toBe(true);
    expect(at("2026-12-28T00:00:00Z")).toBe(false);
    expect(at("2026-12-31T12:00:00Z")).toBe(false);
  });

  it("are down for the rest of the year", () => {
    expect(at("2027-01-01T00:00:00Z")).toBe(false);
    expect(at("2027-06-15T12:00:00Z")).toBe(false);
  });

  it("go by the day in Britain, wherever the server is", () => {
    // Still the 27th in New York, already the 28th in London.
    expect(at("2026-12-27T23:30:00-05:00")).toBe(false);
  });
});

describe("a reader's choice of text size", () => {
  it("is taken as it was kept", () => {
    expect(asTextSize("small")).toBe("small");
    expect(asTextSize("large")).toBe("large");
  });

  it("is regular when nothing was chosen, or what was kept makes no sense", () => {
    expect(asTextSize(undefined)).toBe("regular");
    expect(asTextSize("enormous")).toBe("regular");
  });
});

describe("names and titles", () => {
  it("make a plain address from a title", () => {
    expect(slugify("Sandra’s Xmas list!")).toBe("sandras-xmas-list");
    expect(slugify("Noël pour Zoé")).toBe("noel-pour-zoe");
  });

  it("give a new list its seasonal title", () => {
    expect(defaultListTitle("Chris")).toBe("Chris’s Christmas List");
  });

  it("shorten a name to initials", () => {
    expect(initials("Christopher Monahan")).toBe("CM");
    expect(initials("claude")).toBe("CL");
  });
});
