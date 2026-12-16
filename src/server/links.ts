import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { hostOf } from "@/lib/text";
import type { LinkPreview } from "@/lib/types";
import type { Db } from "./db/types";
import { DAY, now, sha256 } from "./util";

// Link cards. When someone writes a web address in a description, the server
// looks at that page once for a title and a picture, and remembers the answer.

const bare = (url: string): LinkPreview => ({ url, host: hostOf(url), title: null, site: null, image: null, fetched: false });

/** What is already known about each address. Never goes out to the network. */
export async function previewsFor(db: Db, urls: string[]): Promise<Map<string, LinkPreview>> {
  const unique = [...new Set(urls)];
  const result = new Map(unique.map((url) => [url, bare(url)]));
  if (unique.length === 0) return result;
  const rows = await db.selectFrom("link_previews").selectAll().where("id", "in", unique.map(sha256)).execute();
  for (const row of rows) {
    if (result.has(row.url)) result.set(row.url, { url: row.url, host: hostOf(row.url), title: row.title, site: row.site, image: row.image, fetched: true });
  }
  return result;
}

/** Looks at the page behind an address, unless that was done recently, and remembers what it found. */
export async function fetchPreview(db: Db, url: string): Promise<LinkPreview> {
  const id = sha256(url);
  const known = await db.selectFrom("link_previews").selectAll().where("id", "=", id).executeTakeFirst();
  if (known && known.fetched_at > now() - 30 * DAY) {
    return { url, host: hostOf(url), title: known.title, site: known.site, image: known.image, fetched: true };
  }
  let found: Pick<LinkPreview, "title" | "site" | "image"> = { title: null, site: null, image: null };
  try {
    found = await scrape(url);
  } catch {
    // A page that can't be read still gets a card; it just shows the address.
  }
  await db.deleteFrom("link_previews").where("id", "=", id).execute();
  try {
    await db.insertInto("link_previews").values({ id, url, ...found, fetched_at: now() }).execute();
  } catch {
    // Someone else looked it up at the same moment.
  }
  return { url, host: hostOf(url), ...found, fetched: true };
}

/* ---------- fetching someone else's page, carefully ---------- */

function isPrivateAddress(address: string): boolean {
  const v = isIP(address);
  if (v === 4) {
    const [a, b] = address.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  if (v === 6) {
    const lower = address.toLowerCase();
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    return lower === "::" || lower === "::1" || /^f[cd]/.test(lower) || /^fe[89ab]/.test(lower) || lower.startsWith("::ffff:");
  }
  return true;
}

/** Refuses any address that points back into a private network, so link cards can't be used to probe one. */
async function assertPublicHost(hostname: string): Promise<void> {
  const host = hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new Error("private address");
    return;
  }
  if (!host.includes(".") || /\.(local|localhost|internal|lan|home)$/i.test(host)) throw new Error("private name");
  const addresses = await lookup(host, { all: true });
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) throw new Error("private address");
}

async function safeFetch(url: string, hops = 0): Promise<Response> {
  const target = new URL(url);
  if (target.protocol !== "https:" && target.protocol !== "http:") throw new Error("not a web address");
  if (target.port && target.port !== "80" && target.port !== "443") throw new Error("unusual port");
  await assertPublicHost(target.hostname);
  const res = await fetch(target, {
    redirect: "manual",
    signal: AbortSignal.timeout(6000),
    headers: { "user-agent": "Mozilla/5.0 (compatible; LinkPreview/1.0)", accept: "text/html,application/xhtml+xml", "accept-language": "en" },
  });
  if (res.status >= 300 && res.status < 400) {
    const next = res.headers.get("location");
    if (!next || hops >= 4) throw new Error("too many redirects");
    return safeFetch(new URL(next, target).href, hops + 1);
  }
  return res;
}

async function readText(res: Response, limit: number): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  void reader.cancel().catch(() => {});
  return new TextDecoder("utf-8", { fatal: false }).decode(Buffer.concat(chunks).subarray(0, limit));
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? whole;
    const point = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return Number.isFinite(point) && point > 0 && point < 0x110000 ? String.fromCodePoint(point) : whole;
  });
}

function metaContent(html: string, names: string[]): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    if (!key || !names.includes(key)) continue;
    const content = tag.match(/\bcontent\s*=\s*"([^"]*)"/i)?.[1] ?? tag.match(/\bcontent\s*=\s*'([^']*)'/i)?.[1];
    if (content?.trim()) return decodeEntities(content).replace(/\s+/g, " ").trim();
  }
  return null;
}

async function scrape(url: string): Promise<Pick<LinkPreview, "title" | "site" | "image">> {
  const res = await safeFetch(url);
  if (!res.ok || !/html/i.test(res.headers.get("content-type") ?? "")) return { title: null, site: null, image: null };
  const html = await readText(res, 600_000);
  const rawTitle = metaContent(html, ["og:title", "twitter:title"]) ?? decodeEntities(html.match(/<title[^>]*>([^<]{1,400})<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const rawImage = metaContent(html, ["og:image", "og:image:url", "og:image:secure_url", "twitter:image", "twitter:image:src"]);
  let image: string | null = null;
  if (rawImage) {
    try {
      const resolved = new URL(rawImage, res.url || url);
      if (resolved.protocol === "https:" && resolved.href.length <= 600) image = resolved.href;
    } catch {
      image = null;
    }
  }
  return { title: rawTitle ? rawTitle.slice(0, 300) : null, site: metaContent(html, ["og:site_name"])?.slice(0, 120) ?? null, image };
}
