"use client";

import { Fragment, useEffect, useReducer } from "react";
import { findLinks, hostOf } from "@/lib/text";
import type { LinkPreview } from "@/lib/types";
import { call } from "./call";

// What is known about the page behind each link, shared by everything on the
// page so a link is only ever looked up once.
const known = new Map<string, LinkPreview>();
const asking = new Set<string>();
const watchers = new Set<() => void>();

const bare = (url: string): LinkPreview => ({ url, host: hostOf(url), title: null, site: null, image: null, fetched: false });

/** Takes in what the server already knew when it sent the page. */
export function rememberPreviews(previews: LinkPreview[]): void {
  for (const p of previews) if (p.fetched || !known.has(p.url)) known.set(p.url, p);
}

/**
 * What is known about each address. With `live`, anything not yet looked at
 * is looked up shortly after it is written, and the cards fill in when the
 * answer arrives.
 */
export function usePreviews(urls: string[], live: boolean): LinkPreview[] {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    watchers.add(redraw);
    return () => void watchers.delete(redraw);
  }, []);
  const wanted = urls.join("\n");
  useEffect(() => {
    if (!live || !wanted) return;
    // Waits for a pause, so a half-typed address isn't looked up letter by letter.
    const timer = setTimeout(() => {
      for (const url of wanted.split("\n")) {
        if (known.get(url)?.fetched || asking.has(url)) continue;
        asking.add(url);
        call<LinkPreview>("GET", `/api/link-preview?url=${encodeURIComponent(url)}`)
          .then((p) => known.set(url, p))
          .catch(() => known.set(url, { ...bare(url), fetched: true }))
          .finally(() => {
            asking.delete(url);
            watchers.forEach((w) => w());
          });
      }
    }, 900);
    return () => clearTimeout(timer);
  }, [wanted, live]);
  return urls.map((url) => known.get(url) ?? bare(url));
}

/** The links in a description, shown again as cards beneath it. */
export function LinkCards({ previews }: { previews: LinkPreview[] }) {
  if (previews.length === 0) return null;
  return (
    <div className="links">
      {previews.map((p) =>
        p.title ? (
          <a key={p.url} className={p.image ? "card" : "card no-thumb"} href={p.url} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p.image && <img src={p.image} alt="" loading="lazy" referrerPolicy="no-referrer" />}
            <span className="card-words">
              <span className="card-title">{p.title}</span>
              <span className="card-host">{p.host} ↗</span>
            </span>
          </a>
        ) : (
          <a key={p.url} className="chip" href={p.url} target="_blank" rel="noopener noreferrer">
            {p.host} ↗
          </a>
        ),
      )}
    </div>
  );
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

/** Free text as written, with any web address shortened to the name of its site. */
export function Prose({ text }: { text: string }) {
  const links = findLinks(text);
  if (links.length === 0) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let at = 0;
  for (const l of links) {
    parts.push(<Fragment key={`t${l.start}`}>{text.slice(at, l.start)}</Fragment>);
    parts.push(
      <a key={`a${l.start}`} href={l.url} target="_blank" rel="noopener noreferrer">
        {hostOf(l.url)}
      </a>,
    );
    at = l.end;
  }
  parts.push(<Fragment key="end">{text.slice(at)}</Fragment>);
  return <>{parts}</>;
}
