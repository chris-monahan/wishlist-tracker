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
