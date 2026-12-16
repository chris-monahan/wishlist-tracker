// Small text helpers shared by the server and the browser.

const LINK = /\bhttps?:\/\/[^\s<>"]+/gi;

/** The web addresses written in a piece of free text, in order, without repeats. */
export function extractLinks(text: string, max = 6): string[] {
  const found: string[] = [];
  for (const raw of text.match(LINK) ?? []) {
    // Punctuation that ends a sentence is not part of the address.
    let url = raw.replace(/[.,;:!?'’”)\]]+$/, "");
    // …unless the bracket closes one opened inside the address.
    if (raw.startsWith(url + ")") && url.includes("(")) url += ")";
    try {
      const parsed = new URL(url);
      if (!parsed.hostname.includes(".")) continue;
      if (!found.includes(parsed.href)) found.push(parsed.href);
    } catch {
      continue;
    }
    if (found.length >= max) break;
  }
  return found;
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
}

export function possessive(name: string): string {
  return `${name}’s`;
}

/** The title a new list starts with. Seasonal for now; change it here. */
export function defaultListTitle(name: string): string {
  return `${possessive(name)} Christmas List`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** A short random id that is safe in a web address. Works in the browser and on the server. */
export function randomId(bytes = 12): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  let s = "";
  for (const b of buf) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const ID_PATTERN = /^[A-Za-z0-9_-]{10,40}$/;
