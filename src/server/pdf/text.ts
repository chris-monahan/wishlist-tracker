import { findLinks, hostOf } from "@/lib/text";

// Text as the PDF can print it.

// A whole emoji, however many parts it is built from (flags, skin tones,
// families), with the space before it so that none is left behind.
const EMOJI = new RegExp("[ \\t]*\\p{RGI_Emoji}", "gv");

/**
 * Leaves out whatever the PDF's typeface cannot print. Emoji are the usual
 * case. A character the typeface lacks does not come out as a gap but as a
 * wrong letter, so it is better gone.
 */
export function printable(text: string, canPrint: (codePoint: number) => boolean): string {
  let kept = "";
  for (const ch of text.replace(EMOJI, "").replace(/\t/g, " ")) {
    if (ch === "\n" || canPrint(ch.codePointAt(0)!)) kept += ch;
  }
  return kept
    .split("\n")
    .map((line) => line.replace(/ {2,}/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** A run of words, or a web address standing among them. */
export type Part = string | { url: string; host: string };

// The character Unicode keeps for something that isn't text standing in a
// line of text. It holds each address's place while the words are cleaned.
const PLACE = "\uFFFC";

/**
 * Free text as its printable words and the web addresses among them. The
 * addresses are lifted out before anything is left out, so that an address
 * with letters the typeface lacks still leads where it was meant to.
 */
export function wordsAndLinks(text: string, canPrint: (codePoint: number) => boolean): Part[] {
  const raw = text.replaceAll(PLACE, "");
  const links = findLinks(raw);
  let held = "";
  let at = 0;
  for (const l of links) {
    held += raw.slice(at, l.start) + PLACE;
    at = l.end;
  }
  held += raw.slice(at);
  const words = printable(held, (codePoint) => codePoint === PLACE.codePointAt(0) || canPrint(codePoint)).split(PLACE);
  const parts: Part[] = [];
  words.forEach((run, i) => {
    if (run) parts.push(run);
    if (i < links.length) parts.push({ url: links[i].url, host: hostOf(links[i].url) });
  });
  return parts;
}
