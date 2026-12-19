"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ClaimView, EntryView, ListView } from "@/lib/types";
import { call } from "./call";
import { Editor, type SaveState } from "./Editor";
import { Entry, type ClaimActions } from "./Entry";
import { rememberPreviews } from "./Links";

type Filter = "all" | "free" | "mine";

interface Props {
  initial: ListView;
  /** Nothing leaves the page: used to show the list off with made-up content. */
  offline?: boolean;
}

/** A whole list as one viewer sees it: written in place by its author, read and claimed from by everyone else. */
export function ListDocument({ initial, offline = false }: Props) {
  const [view, setView] = useState(initial);
  const [filter, setFilter] = useState<Filter>("all");
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState<Record<string, SaveState>>({});
  const { list, relation, viewer } = view;
  const author = list.author.name;
  const url = `/api/lists/${list.slug}`;

  rememberPreviews([...view.entries, ...view.ideas].flatMap((e) => e.links));

  /* ---------- keeping up with what others do ---------- */

  const refresh = useCallback(async () => {
    if (offline) return;
    try {
      setView(await call<ListView>("GET", url));
    } catch {
      // Still showing what we had; the next look will try again.
    }
  }, [offline, url]);

  useEffect(() => {
    if (offline || !relation.seesClaims) return;
    const look = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = setInterval(look, 8000);
    window.addEventListener("focus", look);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", look);
    };
  }, [offline, refresh, relation.seesClaims]);

  useEffect(() => {
    if (!problem) return;
    const timer = setTimeout(() => setProblem(null), 5000);
    return () => clearTimeout(timer);
  }, [problem]);

  /* ---------- claiming ---------- */

  const actions = useMemo<ClaimActions>(() => {
    const change = (id: string, alter: (e: EntryView) => EntryView | null) =>
      setView((v) => {
        const apply = (entries: EntryView[]) => entries.flatMap((e) => (e.id === id ? (alter(e) ?? []) : e));
        return { ...v, entries: apply(v.entries), ideas: apply(v.ideas) };
      });
    const run = async (request: () => Promise<unknown>, local: () => void) => {
      if (offline) return local();
      try {
        await request();
        local();
      } catch (e) {
        setProblem(e instanceof Error ? e.message : "That didn’t work. Try again.");
      }
      await refresh();
    };
    return {
      claim: (id) => run(() => call("POST", `/api/entries/${id}/claim`), () => change(id, (e) => ({ ...e, claim: viewer && { by: viewer, mine: true, changed: false } }))),
      unclaim: (id) => run(() => call("DELETE", `/api/entries/${id}/claim`), () => change(id, (e) => (e.removed ? null : { ...e, claim: null }))),
      seen: (id) => run(() => call("POST", `/api/entries/${id}/seen`), () => change(id, (e) => ({ ...e, claim: e.claim && { ...e.claim, changed: false } }))),
    };
  }, [offline, refresh, viewer]);

  const claims = useMemo(() => new Map<string, ClaimView | null>([...view.entries, ...view.ideas].map((e) => [e.id, e.claim ?? null])), [view]);

  const shows = (e: EntryView): boolean => filter === "all" || (e.kind === "gift" && (filter === "free" ? !e.claim : Boolean(e.claim?.mine)));
  const hiddenIds = useMemo(() => new Set([...view.entries, ...view.ideas].filter((e) => !shows(e)).map((e) => e.id)), [view, filter]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- the parts of the page ---------- */

  // What the author writes is kept by the editor from here on; only the first copy is handed over.
  const first = useRef(initial);
  const ownEntries = first.current.entries.filter((e) => !e.removed);
  const ownIdeas = first.current.ideas.filter((e) => e.suggestedBy?.id === viewer?.id && !e.removed);

  const kept = view.entries.filter((e) => e.removed);
  const othersIdeas = view.ideas.filter((e) => e.suggestedBy?.id !== viewer?.id || e.removed);
  const hasGifts = view.entries.some((e) => e.kind === "gift") || view.ideas.length > 0;
  const nothingShown = filter !== "all" && [...view.entries, ...view.ideas].every((e) => !shows(e));

  const onProblem = useCallback((message: string) => setProblem(message), []);
  const onListState = useCallback((s: SaveState) => setSaving((all) => ({ ...all, list: s })), []);
  const onIdeasState = useCallback((s: SaveState) => setSaving((all) => ({ ...all, ideas: s })), []);
  const states = Object.values(saving);
  const saveState: SaveState = states.includes("failed") ? "failed" : states.includes("saving") ? "saving" : "saved";

  const entryProps = { relation, viewerId: viewer?.id ?? null, live: !offline && viewer != null, actions };

  return (
    <>
      <header className="head">
        {relation.canEdit ? <TitleField title={list.title} url={url} offline={offline} onProblem={onProblem} /> : <h1>{list.title}</h1>}
        <div className="head-rule" />
        {relation.role === "recipient" && <p className="byline">This list is for you, so you won’t be shown who is getting what.</p>}
        {relation.role === "keeper" && <p className="byline">You’re keeping this list for someone else, so you can see what has been claimed. So can everyone else who has joined.</p>}
        {relation.role === "giver" &&
          (list.forSelf ? (
            <p className="byline">
              A list by {author}. {author} can’t see what’s been claimed.
            </p>
          ) : (
            <p className="byline">
              Kept by {author} for someone else. {author} can see what you claim.
            </p>
          ))}
        {relation.role === "visitor" && <p className="byline">A list by {author}.</p>}
        {relation.canEdit && (
          <div className="head-actions">
            <span className="state" role="status">
              {saveState === "saving" ? "Saving…" : saveState === "failed" ? "Not saved yet. Trying again…" : "Everything is saved"}
            </span>
            <CopyAddress path={`/lists/${list.slug}`} />
            {!offline && <DeleteList title={list.title} url={url} onProblem={onProblem} />}
          </div>
        )}
        {relation.seesClaims && hasGifts && (
          <div className="filter" role="group" aria-label="Show">
            {(
              [
                ["all", "Everything"],
                ["free", "Still unclaimed"],
                ["mine", "Claimed by you"],
              ] as const
            ).map(([key, label]) => (
              <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
                {label}
              </button>
            ))}
          </div>
        )}
      </header>

      <section className={viewer ? "doc is-live" : "doc"} aria-label={list.title}>
        {relation.canEdit ? (
          <>
            <Editor
              slug={list.slug}
              scope="list"
              initial={ownEntries}
              relation={relation}
              claims={claims}
              actions={actions}
              hiddenIds={hiddenIds}
              allowNotes
              invitation="Start typing to add a gift…"
              offline={offline}
              onState={onListState}
              onProblem={onProblem}
            />
            {kept.map((e) => (
              <Entry key={e.id} entry={e} hidden={!shows(e)} {...entryProps} />
            ))}
          </>
        ) : (
          <>
            {view.entries.map((e) => (
              <Entry key={e.id} entry={e} hidden={!shows(e)} {...entryProps} />
            ))}
            {view.entries.length === 0 && <p className="empty">Nothing on the list yet.</p>}
          </>
        )}
        {nothingShown && <p className="empty">Nothing to show here.</p>}
      </section>

      {relation.seesClaims && (relation.canSuggest || othersIdeas.length > 0) && (
        <>
          <section className="part">
            <h2>Other ideas</h2>
            <p>{list.forSelf ? `Things ${author} hasn’t asked for but might like. ${author} can’t see this part of the page.` : "Things that aren’t on the list but might be welcome."}</p>
          </section>
          <section className="doc is-live" aria-label="Other ideas">
            {othersIdeas.map((e) => (
              <Entry key={e.id} entry={e} hidden={!shows(e)} {...entryProps} />
            ))}
            {relation.canSuggest && (
              <Editor
                slug={list.slug}
                scope="ideas"
                initial={ownIdeas}
                relation={relation}
                claims={claims}
                actions={actions}
                hiddenIds={hiddenIds}
                allowNotes={false}
                invitation="Start typing to add an idea of your own…"
                offline={offline}
                onState={onIdeasState}
                onProblem={onProblem}
              />
            )}
          </section>
        </>
      )}

      {relation.role === "visitor" && !viewer && (
        <footer className="cta">
          <p>Sign in to claim things on this list, or to write one of your own.</p>
          <Link className="btn berry" href={offline ? "#" : `/login?next=${encodeURIComponent(`/lists/${list.slug}`)}`}>
            Sign in
          </Link>
        </footer>
      )}

      {problem && (
        <p className="flash" role="alert">
          {problem}
        </p>
      )}
    </>
  );
}

/** The list's title, typed straight into the heading. */
function TitleField({ title, url, offline, onProblem }: { title: string; url: string; offline: boolean; onProblem(message: string): void }) {
  const [value, setValue] = useState(title);
  const saved = useRef(title);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  useEffect(() => {
    const next = value.replace(/\s+/g, " ").trim();
    if (offline || !next || next === saved.current) return;
    const timer = setTimeout(() => {
      call("PATCH", url, { title: next })
        .then(() => {
          saved.current = next;
          document.title = next;
        })
        .catch((e: unknown) => onProblem(e instanceof Error ? e.message : "The title couldn’t be saved."));
    }, 700);
    return () => clearTimeout(timer);
  }, [offline, onProblem, url, value]);

  return (
    <textarea
      ref={ref}
      rows={1}
      className="title-field"
      aria-label="Title of this list"
      placeholder="Give it a title"
      maxLength={200}
      value={value}
      onChange={(e) => setValue(e.target.value.replace(/\n/g, " "))}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onBlur={() => {
        if (!value.trim()) setValue(saved.current);
      }}
    />
  );
}

function CopyAddress({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="textbtn"
      title="Anyone you give the address to can read this list. Only people who have joined can claim from it."
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.origin + path);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          window.prompt("This list’s address:", window.location.origin + path);
        }
      }}
    >
      {copied ? "Address copied" : "Copy this list’s address"}
    </button>
  );
}

function DeleteList({ title, url, onProblem }: { title: string; url: string; onProblem(message: string): void }) {
  return (
    <button
      type="button"
      className="textbtn danger"
      onClick={async () => {
        if (!window.confirm(`Delete “${title}” and everything on it? This can’t be undone.`)) return;
        try {
          await call("DELETE", url);
          window.location.href = "/";
        } catch (e) {
          onProblem(e instanceof Error ? e.message : "The list couldn’t be deleted.");
        }
      }}
    >
      Delete this list
    </button>
  );
}
