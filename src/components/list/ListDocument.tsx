"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent as ReactMouseEvent } from "react";
import { runFrom } from "@/lib/runs";
import { savedWhen } from "@/lib/text";
import { TEXT_SIZE_COOKIE, TEXT_SIZES, type TextSize } from "@/lib/textSize";
import type { ChatMessage, EntryView, ListView } from "@/lib/types";
import { call } from "./call";
import { ListContext, useList, type GiverActions, type ListContextValue } from "./context";
import { Editor, type SaveState } from "./Editor";
import { Entry, HiddenLine, HiddenNotes } from "./Entry";
import { Flourish, HollyRule } from "./Festive";
import { rememberPreviews } from "./Links";

interface Props {
  initial: ListView;
  /** The size of type this reader chose before. */
  textSize?: TextSize;
  /** The Christmas decorations are up. */
  festive?: boolean;
  /** Nothing leaves the page: used to show the list off with made-up content. */
  offline?: boolean;
  /** Made-up secret chats to go with made-up content. */
  sampleChats?: Record<string, ChatMessage[]>;
}

const NO_CHATS: Record<string, ChatMessage[]> = {};

type Show = "all" | "gifts";
const SHOW_KEY = "wishlist.show";
const IDEAS_KEY = "wishlist.ideas";

/** A whole list as one viewer sees it: written in place by its author, read by everyone else. */
export function ListDocument({ initial, textSize = "regular", festive = false, offline = false, sampleChats = NO_CHATS }: Props) {
  const [view, setView] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState<Record<string, SaveState>>({});
  const [removedCount, setRemovedCount] = useState(initial.removedCount);
  // Whether to show the notes between the gifts. Remembered in this browser only.
  const [show, setShow] = useState<Show>("all");
  const [writtenNotes, setWrittenNotes] = useState(() => initial.entries.some((e) => e.kind === "note"));
  useEffect(() => {
    if (offline) return;
    // Someone sent straight to a note, by a search result say, is shown the
    // notes for this visit whatever they chose before. Their choice is kept.
    const arriveAtNote = () => {
      const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      if (!target?.matches(".entry.note")) return false;
      setShow("all");
      // Once it is back on the page.
      requestAnimationFrame(() => target.scrollIntoView({ block: "center" }));
      return true;
    };
    // A list with no notes on it has nothing to hide, and no way on the page to stop hiding. Its
    // writer is shown the first note they write here, whatever they chose elsewhere.
    const anyNotes = initial.entries.some((e) => e.kind === "note");
    if (!arriveAtNote() && anyNotes && window.localStorage.getItem(SHOW_KEY) === "gifts") setShow("gifts");
    window.addEventListener("hashchange", arriveAtNote);
    return () => window.removeEventListener("hashchange", arriveAtNote);
    // Only what was on the list when the page arrived matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offline]);
  // Whether the ideas other people have added are folded away. Remembered in this browser only.
  const [ideasHidden, setIdeasHidden] = useState(false);
  useEffect(() => {
    if (offline) return;
    // Someone sent straight to an idea is shown the ideas for this visit, as with a note.
    const arriveAtIdea = () => {
      const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      if (!target?.closest(".ideas-band")) return false;
      setIdeasHidden(false);
      requestAnimationFrame(() => target.scrollIntoView({ block: "center" }));
      return true;
    };
    if (!arriveAtIdea() && window.localStorage.getItem(IDEAS_KEY) === "hidden") setIdeasHidden(true);
    window.addEventListener("hashchange", arriveAtIdea);
    return () => window.removeEventListener("hashchange", arriveAtIdea);
  }, [offline]);
  const hideIdeas = (hide: boolean) => {
    setIdeasHidden(hide);
    if (!offline) window.localStorage.setItem(IDEAS_KEY, hide ? "hidden" : "shown");
  };
  const choose = (next: Show) => {
    setShow(next);
    if (!offline) window.localStorage.setItem(SHOW_KEY, next);
  };
  // How large the words are. Remembered in this browser, for every list.
  const [size, setSize] = useState(textSize);
  const resize = (next: TextSize) => {
    setSize(next);
    if (!offline) document.cookie = `${TEXT_SIZE_COOKIE}=${next}; path=/; max-age=${365 * 24 * 60 * 60}; samesite=lax`;
  };
  const [undo, setUndo] = useState<{ text: string; undo(): void } | null>(null);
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

  // The offer to undo a removal is only made for a short while.
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 9000);
    return () => clearTimeout(timer);
  }, [undo]);

  /* ---------- the secret chats ---------- */

  const [openChat, setOpenChat] = useState<string | null>(null);
  const [chatAtSide, setChatAtSide] = useState(false);
  const unsent = useRef(new Map<string, string>()).current;
  const savers = useRef(new Set<() => Promise<boolean>>()).current;
  const [focusChat, setFocusChat] = useState<string | null>(null);
  const [readUpTo, setReadUpTo] = useState<Map<string, number>>(() => new Map());
  // What counts as new is measured from the visit before this one, however long this page stays open.
  const since = useRef(initial.lastVisit).current;

  const toggleChat = useCallback((id: string) => {
    setFocusChat(null);
    setOpenChat((open) => (open === id ? null : id));
  }, []);
  const closeChat = useCallback(() => {
    setFocusChat(null);
    setOpenChat(null);
  }, []);

  // A chat always starts under its gift; being at the side doesn't outlast the chat that was put there.
  useEffect(() => {
    if (!openChat) setChatAtSide(false);
  }, [openChat]);

  // Under its gift, a chat is put away by a click anywhere outside that gift.
  // It goes on the click and not on the press. Putting it away moves
  // everything below it up the page; done on the press, that pulled whatever
  // was being pressed out from under the pointer before the click arrived.
  useEffect(() => {
    if (!openChat) return;
    const outside = (e: MouseEvent) => {
      // A press on the page's own scrollbar is not a click on the page.
      const page = document.documentElement;
      if (e.clientX >= page.clientWidth || e.clientY >= page.clientHeight) return false;
      const entry = document.getElementById(`e-${openChat}`);
      if (!entry || entry.contains(e.target as Node)) return false;
      // Out at the side it stays until it is closed on purpose. Asked of the
      // page itself, because on a narrow screen there is no side to be at.
      const pane = entry.querySelector(".chat");
      return !(pane && getComputedStyle(pane).position === "fixed");
    };
    // Both ends of the click have to be outside, so that dragging out of the
    // chat, to select what someone said, doesn't put it away.
    let pressedOutside = false;
    const press = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const click = (e: MouseEvent) => {
      if (!pressedOutside || !outside(e)) return;
      // Only this chat: the same click may just have opened another.
      setOpenChat((open) => (open === openChat ? null : open));
      setFocusChat((focus) => (focus === openChat ? null : focus));
    };
    document.addEventListener("pointerdown", press);
    document.addEventListener("click", click);
    return () => {
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("click", click);
    };
  }, [openChat]);
  const markRead = useCallback((id: string, newest: number) => setReadUpTo((seen) => ((seen.get(id) ?? 0) >= newest ? seen : new Map(seen).set(id, newest))), []);

  /* ---------- saying you're getting something ---------- */

  const actions = useMemo<GiverActions>(() => {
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
    const others = (e: EntryView) => (e.getting ?? []).filter((p) => p.id !== viewer?.id);
    return {
      claim: (id) =>
        run(
          () => call("POST", `/api/entries/${id}/claim`),
          () => {
            change(id, (e) => ({ ...e, getting: [...(viewer ? [viewer] : []), ...others(e)], mine: true, changed: false }));
            // Opens the chat with the cursor ready, in case they want to say what exactly they're getting.
            setOpenChat(id);
            setFocusChat(id);
          },
        ),
      unclaim: (id) => run(() => call("DELETE", `/api/entries/${id}/claim`), () => change(id, (e) => (e.removed ? null : { ...e, getting: others(e), mine: false, changed: false }))),
      seen: (id) => run(() => call("POST", `/api/entries/${id}/seen`), () => change(id, (e) => ({ ...e, changed: false }))),
    };
  }, [offline, refresh, viewer]);

  const context = useMemo<ListContextValue>(
    () => ({
      relation,
      viewerId: viewer?.id ?? null,
      author,
      forSelf: list.forSelf,
      live: !offline && viewer != null,
      offline,
      textSize: size,
      festive,
      actions,
      chat: { open: openChat, toggle: toggleChat, close: closeChat, atSide: chatAtSide, setAtSide: setChatAtSide, unsent, focus: focusChat, since, readUpTo, markRead, samples: sampleChats },
      refresh,
      savers,
      status: new Map([...view.entries, ...view.ideas].map((e) => [e.id, e])),
    }),
    [actions, author, chatAtSide, closeChat, festive, focusChat, list.forSelf, markRead, offline, openChat, readUpTo, refresh, relation, sampleChats, savers, since, size, toggleChat, unsent, view.entries, view.ideas, viewer],
  );

  /* ---------- the parts of the page ---------- */

  // What the author writes is kept by the editor from here on; only the first copy is handed over.
  const first = useRef(initial);
  const ownEntries = first.current.entries.filter((e) => !e.removed);
  const ownIdeas = first.current.ideas.filter((e) => e.suggestedBy?.id === viewer?.id && !e.removed);
  const othersIdeas = view.ideas.filter((e) => e.suggestedBy?.id !== viewer?.id || e.removed);

  const onProblem = useCallback((message: string) => setProblem(message), []);
  // When everything on the page was last safely saved: by this visit's own saves once there are
  // any, and before that by what the server knows of the list's own words.
  const [savedAt, setSavedAt] = useState<number | null>(initial.savedAt ?? null);
  const parts = useRef<Record<string, SaveState>>({});
  const onState = useCallback((part: string, s: SaveState) => {
    const was = parts.current[part];
    if (was === s) return;
    parts.current = { ...parts.current, [part]: s };
    setSaving(parts.current);
    if (s === "saved" && was) setSavedAt(Date.now());
  }, []);
  const onListState = useCallback((s: SaveState) => onState("list", s), [onState]);
  const onIdeasState = useCallback((s: SaveState) => onState("ideas", s), [onState]);
  const onTitleState = useCallback((s: SaveState) => onState("title", s), [onState]);

  // An author's file should hold what is on their screen, so anything still
  // waiting to be saved is saved first.
  const pdfUrl = `/lists/${list.slug}/pdf`;
  const savePdf = async (e: ReactMouseEvent) => {
    if (offline) return e.preventDefault();
    if (savers.size === 0) return;
    e.preventDefault();
    const saved = await Promise.all([...savers].map((settle) => settle()));
    if (saved.every(Boolean)) window.location.assign(pdfUrl);
    else setProblem("Your latest changes couldn’t be saved, so the file would be out of date. Try again in a moment.");
  };
  const onHasNotes = useCallback((has: boolean) => setWrittenNotes(has), []);
  const showNotes = () => choose("all");
  const hasNotes = relation.canEdit ? writtenNotes : view.entries.some((e) => e.kind === "note");
  const onSaved = useCallback((result: { removed: number }) => setRemovedCount(result.removed), []);
  const onRemoved = useCallback((what: { text: string; undo(): void }) => setUndo(what), []);
  const states = Object.values(saving);
  const saveState: SaveState = states.includes("failed") ? "failed" : states.includes("saving") ? "saving" : "saved";
  // Always there for a list's writer. Someone adding ideas of their own sees it once they have written something.
  const badge = relation.canEdit || saveState !== "saved" || savedAt != null;

  return (
    <ListContext.Provider value={context}>
      {/* A column the height of the page, so that the last part of it can run on to the bottom. */}
      <div className={offline ? "list-page is-sample" : "list-page"} data-text={size}>
      <header className="head">
        {relation.canEdit ? <TitleField title={list.title} url={url} offline={offline} onState={onTitleState} onProblem={onProblem} /> : <h1>{list.title}</h1>}
        {festive ? <HollyRule /> : <div className="head-rule" />}
        {relation.role === "recipient" && <p className="byline">This list is for you, so you won’t be shown who is getting what.</p>}
        {relation.role === "keeper" && <p className="byline">You’re keeping this list for someone else, so you can see who is getting what. So can everyone else who has joined.</p>}
        {relation.role === "giver" &&
          (list.forSelf ? (
            <p className="byline">
              A list by {author}. {author} can’t see who is getting what.
            </p>
          ) : (
            <p className="byline">
              Kept by {author} for someone else. {author} can see what you say you’re getting.
            </p>
          ))}
        {relation.role === "visitor" && <p className="byline">A list by {author}.</p>}
        <div className="head-actions">
          {relation.canEdit && <CopyAddress path={`/lists/${list.slug}`} />}
          {/* A plain link, so the browser saves the file rather than opening a page. */}
          <a className="textbtn" href={offline ? "#" : pdfUrl} onClick={savePdf} title="The gifts and notes on this list, as a file to keep or print.">
            Save as PDF
          </a>
          {relation.canEdit && (
            <>
              {removedCount > 0 && (
                <Link className="textbtn" href={offline ? "#" : `/lists/${list.slug}/removed`}>
                  Removed gifts · {removedCount}
                </Link>
              )}
              {!offline && <DeleteList title={list.title} url={url} onProblem={onProblem} />}
            </>
          )}
        </div>
        <div className="view">
          {hasNotes && (
            <label className="toggle">
              <input type="checkbox" checked={show === "gifts"} onChange={(e) => choose(e.target.checked ? "gifts" : "all")} />
              Hide notes
            </label>
          )}
          <div className="switch sizes" role="group" aria-label="Text size">
            {TEXT_SIZES.map((s) => (
              <button key={s} type="button" className={s} aria-pressed={size === s} aria-label={`${s[0].toUpperCase()}${s.slice(1)} text`} title={`${s[0].toUpperCase()}${s.slice(1)} text`} onClick={() => resize(s)}>
                A
              </button>
            ))}
          </div>
        </div>
      </header>

      <section className={viewer ? "doc is-live" : "doc"} aria-label={list.title}>
        {relation.canEdit ? (
          <Editor
            slug={list.slug}
            scope="list"
            initial={ownEntries}
            allowNotes
            hideNotes={show === "gifts"}
            onShowNotes={showNotes}
            onHasNotes={onHasNotes}
            invitation="Start typing to add a gift…"
            onState={onListState}
            onSaved={onSaved}
            onRemoved={onRemoved}
            onProblem={onProblem}
          />
        ) : (
          <>
            {view.entries.map((e, i) => (
              <Fragment key={e.id}>
                <HiddenNotes count={show === "gifts" ? runFrom(view.entries, i, (other) => other.kind === "note") : 0} onShow={showNotes} />
                <Entry entry={e} hidden={show === "gifts" && e.kind === "note"} />
              </Fragment>
            ))}
            {view.entries.length === 0 && <p className="empty">Nothing on the list yet.</p>}
          </>
        )}
        {festive && <Flourish />}
      </section>

      {relation.seesClaims && (relation.canSuggest || othersIdeas.length > 0) && (
        // Set on a ground of its own: this part is the givers', not the author's.
        <div className={ideasHidden ? "ideas-band is-folded" : "ideas-band"}>
          <section className="part">
            <h2>Other ideas</h2>
            {ideasHidden ? (
              <HiddenLine label={view.ideas.length === 0 ? "Hidden" : view.ideas.length === 1 ? "1 idea hidden" : `${view.ideas.length} ideas hidden`} title="Show other ideas" onShow={() => hideIdeas(false)} />
            ) : (
              <p>
                {list.forSelf ? `Secret suggestions from others. ${author} won’t see these.` : "Suggestions from others. Everyone who has joined can see these."}{" "}
                <button type="button" className="textbtn" aria-label="Hide other ideas" onClick={() => hideIdeas(true)}>
                  Hide
                </button>
              </p>
            )}
          </section>
          {/* Kept on the page while hidden, so an idea half written is not lost by hiding it. */}
          <section className="doc is-live" aria-label="Other ideas" hidden={ideasHidden}>
            {othersIdeas.map((e) => (
              <Entry key={e.id} entry={e} />
            ))}
            {relation.canSuggest && (
              <Editor
                slug={list.slug}
                scope="ideas"
                initial={ownIdeas}
                allowNotes={false}
                invitation="Start typing to add an idea of your own…"
                onState={onIdeasState}
                onRemoved={onRemoved}
                onProblem={onProblem}
              />
            )}
          </section>
        </div>
      )}

      {relation.role === "visitor" && !viewer && (
        <footer className="cta">
          <p>Sign in to say what you’re getting from this list, or to write one of your own.</p>
          <Link className="btn berry" href={offline ? "#" : `/login?next=${encodeURIComponent(`/lists/${list.slug}`)}`}>
            Sign in
          </Link>
        </footer>
      )}

      </div>

      <SaveBadge shown={badge} state={saveState} savedAt={savedAt} />
      {problem ? (
        <p className="flash" role="alert">
          {problem}
        </p>
      ) : (
        undo && (
          <p className="flash" role="status">
            {undo.text}
            <button
              type="button"
              onClick={() => {
                undo.undo();
                setUndo(null);
              }}
            >
              Undo
            </button>
          </p>
        )
      )}
    </ListContext.Provider>
  );
}

/** The list's title, typed straight into the heading. */
/**
 * Whether what has been written is safely saved, and when it last was. It
 * floats in a corner of the screen, out of the way of the page, so that its
 * words can change as often as they need to without moving anything.
 */
function SaveBadge({ shown, state, savedAt }: { shown: boolean; state: SaveState; savedAt: number | null }) {
  // The hour depends on where the reader is, which only their browser knows.
  const inBrowser = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  if (!shown) return null;
  return (
    <div className={`save-badge is-${state}`} role="status">
      <span className="save-state">{state === "saving" ? "Saving…" : state === "failed" ? "Not saved yet. Trying again…" : "Everything is saved"}</span>
      {inBrowser && savedAt != null && <span className="save-when">Last saved {savedWhen(savedAt)}</span>}
    </div>
  );
}

function TitleField({ title, url, offline, onState, onProblem }: { title: string; url: string; offline: boolean; onState(state: SaveState): void; onProblem(message: string): void }) {
  const { savers } = useList();
  const [value, setValue] = useState(title);
  const saved = useRef(title);
  const ref = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wanted = useRef(title);
  wanted.current = value.replace(/\s+/g, " ").trim();
  const busy = useRef(false);

  /** Saves the title as it now reads, and says whether that worked. */
  const save = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    const next = wanted.current;
    if (offline || !next || next === saved.current) return true;
    onState("saving");
    busy.current = true;
    try {
      await call("PATCH", url, { title: next });
      saved.current = next;
      document.title = next;
    } catch (e) {
      busy.current = false;
      onState("failed");
      onProblem(e instanceof Error ? e.message : "The title couldn’t be saved.");
      return false;
    }
    busy.current = false;
    // The title may have moved on while that was being saved, even back to what it was before.
    if (wanted.current && wanted.current !== next) return save();
    onState("saved");
    return true;
  }, [offline, onProblem, onState, url]);
  useEffect(() => {
    savers.add(save);
    return () => void savers.delete(save);
  }, [savers, save]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  useEffect(() => {
    const next = value.replace(/\s+/g, " ").trim();
    if (offline || !next) return;
    if (next === saved.current) {
      // Back to what is saved: nothing left to wait for, unless a save is on its way.
      if (!busy.current) onState("saved");
      return;
    }
    onState("saving");
    timer.current = setTimeout(() => void save(), 700);
    return () => clearTimeout(timer.current);
  }, [offline, onState, save, value]);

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
      title="Anyone you give the address to can read this list. Only people who have joined can say what they’re getting."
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
