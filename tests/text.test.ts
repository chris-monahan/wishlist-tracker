import { describe, expect, it } from "vitest";
import { defaultListTitle, extractLinks, initials, slugify } from "@/lib/text";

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
