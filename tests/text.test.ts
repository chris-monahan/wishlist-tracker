import { describe, expect, it } from "vitest";
import { asTextSize } from "@/lib/textSize";
import { defaultListTitle, extractLinks, hostOf, initials, pathOf, slugify } from "@/lib/text";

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
