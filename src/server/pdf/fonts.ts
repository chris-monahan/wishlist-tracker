import { readFileSync } from "node:fs";
import path from "node:path";
import { Font } from "@react-pdf/renderer";
import * as fontkit from "fontkit";

// Fraunces, the typeface of the list pages, as files a PDF can carry inside
// it. Each cut comes in two parts: "latin" has the letters of English and
// western Europe, "latin-ext" the rest of the Latin alphabet (Ł, ř, ş). The
// licence sits beside the files.

const DIR = path.join(process.cwd(), "src/server/pdf/fonts");
const PARTS = [
  { family: "Fraunces", set: "latin" },
  { family: "Fraunces Ext", set: "latin-ext" },
];
const CUTS = [
  { cut: "400-normal", fontWeight: 400, fontStyle: "normal" },
  { cut: "400-italic", fontWeight: 400, fontStyle: "italic" },
  { cut: "600-normal", fontWeight: 600, fontStyle: "normal" },
] as const;

const file = (set: string, cut: string) => path.join(DIR, `fraunces-${set}-${cut}.woff`);

/** The family to set text in: the first part, falling back to the second letter by letter. */
export const SERIF = PARTS.map((p) => p.family);

let canPrint: ((codePoint: number) => boolean) | null = null;

/** Makes the typeface known to the PDF library, and says which characters it can print. */
export function typeface(): { canPrint(codePoint: number): boolean } {
  if (!canPrint) {
    for (const { family, set } of PARTS) {
      Font.register({ family, fonts: CUTS.map(({ cut, fontWeight, fontStyle }) => ({ src: file(set, cut), fontWeight, fontStyle })) });
    }
    // Left to itself the library breaks long words with hyphens of its own.
    Font.registerHyphenationCallback((word) => [word]);
    const parts = PARTS.map(({ set }) => fontkit.create(readFileSync(file(set, CUTS[0].cut))) as fontkit.Font);
    canPrint = (codePoint) => parts.some((part) => part.hasGlyphForCodePoint(codePoint));
  }
  return { canPrint };
}
