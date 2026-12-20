// Small text helpers shared by the server and the browser.

const LINK = /\bhttps?:\/\/[^\s<>"]+/gi;

export interface FoundLink {
  /** Where in the text the address starts and ends. */
  start: number;
  end: number;
  url: string;
}

/** Every web address written in a piece of free text, with where it sits. */
export function findLinks(text: string): FoundLink[] {
  const found: FoundLink[] = [];
  for (const match of text.matchAll(LINK)) {
    const raw = match[0];
    // Punctuation that ends a sentence is not part of the address.
    let written = raw.replace(/[.,;:!?'’”)\]]+$/, "");
    // …unless the bracket closes one opened inside the address.
    if (raw.startsWith(written + ")") && written.includes("(")) written += ")";
    try {
      const parsed = new URL(written);
      if (!parsed.hostname.includes(".")) continue;
      found.push({ start: match.index, end: match.index + written.length, url: parsed.href });
    } catch {
      continue;
    }
  }
  return found;
}

/** The web addresses written in a piece of free text, in order, without repeats. */
export function extractLinks(text: string, max = 6): string[] {
  return [...new Set(findLinks(text).map((l) => l.url))].slice(0, max);
}

/**
 * A description as it should read: a line that is nothing but web addresses
 * is left out, because the cards beneath already show those.
 */
export function readable(text: string): string {
  return text
    .split("\n")
    .filter((line) => {
      const links = findLinks(line);
      if (links.length === 0) return true;
      let rest = line;
      for (const l of [...links].reverse()) rest = rest.slice(0, l.start) + rest.slice(l.end);
      return rest.trim() !== "";
    })
    .join("\n")
    .trim();
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * The rest of an address after the name of its site, as someone would read
 * it. Empty for a site's front page.
 */
export function pathOf(url: string): string {
  try {
    const { pathname, search, hash } = new URL(url);
    const rest = (pathname === "/" ? "" : pathname) + search + hash;
    try {
      return decodeURI(rest);
    } catch {
      return rest;
    }
  } catch {
    return "";
  }
}

/**
 * When something was saved, as someone would say it a moment or a week
 * later: the time if it was today, and the day if it was not.
 */
export function savedWhen(at: number, now: number = Date.now()): string {
  const then = new Date(at);
  const today = new Date(now);
  if (then.toDateString() === today.toDateString()) return `at ${then.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
  const sameYear = then.getFullYear() === today.getFullYear();
  return `on ${then.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) })}`;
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
