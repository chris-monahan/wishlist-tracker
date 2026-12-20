"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type TextareaHTMLAttributes } from "react";
import { runFrom } from "@/lib/runs";
import { extractLinks, randomId } from "@/lib/text";
import type { EntryDraft, EntryKind, EntryView } from "@/lib/types";
import { Ask } from "./Ask";
import { call, uploadPicture } from "./call";
import { ChatMark, ChatPanel } from "./Chat";
import { useList } from "./context";
import { GettingAside, GettingNotices, HiddenNotes } from "./Entry";
import { IconButton, MoreMenu, type MenuItem } from "./Icon";
import { LinkCards, usePreviews } from "./Links";

// A list is written like a page of a document: a run of blocks, each a gift
// or a note, typed straight into place. There is no form and no save button.
// What can be done to a block is offered in the margin beside the one being
// written, and every pause in typing is saved.

export type SaveState = "saved" | "saving" | "failed";
type Block = EntryDraft;
type FieldName = "title" | "body";

const blank = (kind: EntryKind = "gift"): Block => ({ id: randomId(), kind, title: "", body: "", image: null });
const isBlank = (b: Block): boolean => !b.title.trim() && !b.body.trim() && !b.image;
const written = (blocks: Block[]): Block[] => blocks.filter((b) => !isBlank(b));

/** There is always one empty gift at the end, waiting to be typed into. */
function withDraft(blocks: Block[]): Block[] {
  const last = blocks[blocks.length - 1];
  return last && isBlank(last) && last.kind === "gift" ? blocks : [...blocks, blank()];
}

/** A text box that grows with what is typed in it and has no visible edges. */
function Text({ value, className, ...rest }: { value: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const { textSize } = useList();
  const fit = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);
  useLayoutEffect(fit, [fit, value, textSize]);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let width = el.clientWidth;
    const watcher = new ResizeObserver(() => {
      if (el.clientWidth !== width) {
        width = el.clientWidth;
        fit();
      }
    });
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [fit]);
  return <textarea ref={ref} rows={1} value={value} className={`field ${className ?? ""}`} spellCheck {...rest} />;
}

interface Props {
  slug: string;
  /** "list" for the list's own entries; "ideas" for the writer's ideas on someone else's list. */
  scope: "list" | "ideas";
  initial: EntryView[];
  /** Show only the gifts, leaving the notes between them out of sight. */
  hideNotes?: boolean;
  /** Asked for by pressing the line that stands where notes are hidden. */
  onShowNotes?(): void;
  /** Told whether anything written here is a note. */
  onHasNotes?(has: boolean): void;
  allowNotes: boolean;
  /** Shown in the empty gift at the end. */
  invitation: string;
  onState(state: SaveState): void;
  /** Told after each save how many gifts are now set aside from the list. */
  onSaved?(result: { removed: number }): void;
  /** Told when something is removed, with the way to bring it back. */
  onRemoved?(what: { text: string; undo(): void }): void;
  onProblem(message: string): void;
}

export function Editor({ slug, scope, initial, hideNotes, onShowNotes, onHasNotes, allowNotes, invitation, onState, onSaved, onRemoved, onProblem }: Props) {
  const { offline, savers, relation, refresh } = useList();
  const [blocks, setBlocks] = useState<Block[]>(() => initial.map(({ id, kind, title, body, image }) => ({ id, kind, title, body, image })));
  const [activeId, setActiveId] = useState<string | null>(null);
  const [focusOn, setFocusOn] = useState<{ id: string; field: FieldName; end: boolean; n: number } | null>(null);
  const [busyPicture, setBusyPicture] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const pictureFor = useRef<string | null>(null);

  // The draft's id is made in the browser, so it is added once the page is live.
  useEffect(() => setBlocks(withDraft), []);

  /* ---------- saving ---------- */

  const latest = useRef(blocks);
  latest.current = blocks;
  const sent = useRef(JSON.stringify(written(blocks)));
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inFlight = useRef(false);

  const save = useCallback(
    async (leaving = false) => {
      clearTimeout(timer.current);
      timer.current = undefined;
      const entries = written(latest.current);
      const payload = JSON.stringify(entries);
      if (payload === sent.current) return;
      if (offline) {
        sent.current = payload;
        onState("saved");
        return;
      }
      if (inFlight.current && !leaving) {
        timer.current = setTimeout(() => void save(), 300);
        return;
      }
      inFlight.current = true;
      onState("saving");
      try {
        const result = await call<{ removed: number }>("PUT", `/api/lists/${slug}/entries`, { scope, entries }, leaving);
        sent.current = payload;
        onState("saved");
        onSaved?.(result);
        // Someone who can say what they are getting needs that offered on
        // what they have just written, without waiting for the page's next
        // regular look at the server.
        if (relation.seesClaims) void refresh();
      } catch (e) {
        onState("failed");
        onProblem(e instanceof Error ? e.message : "That couldn’t be saved.");
        timer.current = setTimeout(() => void save(), 5000);
      } finally {
        inFlight.current = false;
      }
      if (JSON.stringify(written(latest.current)) !== sent.current && !timer.current) timer.current = setTimeout(() => void save(), 300);
    },
    [offline, onProblem, onSaved, onState, refresh, relation.seesClaims, scope, slug],
  );

  useEffect(() => {
    if (JSON.stringify(written(blocks)) === sent.current) {
      // Back to what is saved, as after typing a letter and deleting it:
      // there is nothing left to wait for, unless a save is on its way.
      if (!inFlight.current) onState("saved");
      return;
    }
    // Said from the first keystroke, so the page never claims that
    // everything is saved while something is still waiting to be.
    onState("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = undefined;
      void save();
    }, 700);
  }, [blocks, onState, save]);

  // Asked for by anything that needs the saved list to be the one on screen.
  const settle = useCallback(async (): Promise<boolean> => {
    for (let tries = 0; tries < 50; tries++) {
      if (inFlight.current) {
        await new Promise((done) => setTimeout(done, 100));
        continue;
      }
      if (JSON.stringify(written(latest.current)) === sent.current) return true;
      await save();
      // Still not sent, with nothing on its way: that attempt failed.
      if (!inFlight.current && JSON.stringify(written(latest.current)) !== sent.current) return false;
    }
    return false;
  }, [save]);
  useEffect(() => {
    savers.add(settle);
    return () => void savers.delete(settle);
  }, [savers, settle]);

  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === "hidden") void save(true);
    };
    const leave = () => void save(true);
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("pagehide", leave);
      void save(true);
    };
  }, [save]);

  const hasNotes = blocks.some((b) => b.kind === "note" && !isBlank(b));
  useEffect(() => onHasNotes?.(hasNotes), [hasNotes, onHasNotes]);

  /* ---------- where the cursor is ---------- */

  useLayoutEffect(() => {
    if (!focusOn) return;
    const el = root.current?.querySelector<HTMLTextAreaElement>(`[data-block="${focusOn.id}"] [data-field="${focusOn.field}"]`) ?? root.current?.querySelector<HTMLTextAreaElement>(`[data-block="${focusOn.id}"] [data-field]`);
    if (!el) return;
    el.focus();
    const at = focusOn.end ? el.value.length : 0;
    el.setSelectionRange(at, at);
  }, [focusOn]);

  const focus = (id: string, field: FieldName = "title", end = true) => {
    setActiveId(id);
    setFocusOn((prev) => ({ id, field, end, n: (prev?.n ?? 0) + 1 }));
  };

  useEffect(() => {
    const away = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setActiveId(null);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, []);

  // An entry left empty was never written: it goes when the cursor moves on.
  useEffect(() => {
    setBlocks((bs) => {
      const kept = bs.filter((b, i) => b.id === activeId || !isBlank(b) || i === bs.length - 1);
      return kept.length === bs.length ? bs : withDraft(kept);
    });
  }, [activeId]);

  /** Moves to the text box before or after this one, as the arrow keys would in one long page. */
  const step = (from: HTMLTextAreaElement, by: 1 | -1): boolean => {
    const all = Array.from(root.current?.querySelectorAll<HTMLTextAreaElement>("[data-field]") ?? []).filter((el) => el === from || el.offsetParent !== null);
    const next = all[all.indexOf(from) + by];
    if (!next) return false;
    next.focus();
    const at = by === 1 ? 0 : next.value.length;
    next.setSelectionRange(at, at);
    return true;
  };

  /* ---------- changing blocks ---------- */

  const change = (id: string, patch: Partial<Block>) => setBlocks((bs) => withDraft(bs.map((b) => (b.id === id ? { ...b, ...patch } : b))));

  const insertAt = (index: number, kind: EntryKind = "gift") => {
    const fresh = blank(kind);
    setBlocks((bs) => withDraft([...bs.slice(0, index), fresh, ...bs.slice(index)]));
    focus(fresh.id, kind === "gift" ? "title" : "body");
  };

  /** Goes to a new line below this block, reusing an empty one if it is already there. */
  const continueBelow = (index: number) => {
    const next = blocks[index + 1];
    if (next && isBlank(next)) focus(next.id, next.kind === "gift" ? "title" : "body");
    else insertAt(index + 1);
  };

  // With the notes put out of sight, the editor works as if they weren't
  // there: moving and removing go by the gifts that can be seen.
  const unseen = (b: Block | undefined) => Boolean(hideNotes) && b?.kind === "note";
  // One that is being written stays in view until its writer moves on.
  const hiddenNote = (b: Block) => unseen(b) && activeId !== b.id;
  const seenFrom = (index: number, by: 1 | -1): number => {
    let at = index + by;
    while (unseen(blocks[at])) at += by;
    return at;
  };

  const remove = (index: number) => {
    const gone = blocks[index];
    const before = blocks[seenFrom(index, -1)];
    const after = blocks[seenFrom(index, 1)];
    setBlocks((bs) => withDraft(bs.filter((_, i) => i !== index)));
    if (gone && !isBlank(gone)) {
      onRemoved?.({
        text: gone.kind === "note" ? "Note removed." : gone.title ? `“${gone.title}” removed.` : "Gift removed.",
        // Goes back where it was, or as near as the list now allows. Sending
        // it again is also what tells the server to bring it back.
        undo: () => {
          setBlocks((bs) => (bs.some((b) => b.id === gone.id) ? bs : withDraft([...bs.slice(0, Math.min(index, bs.length - 1)), gone, ...bs.slice(Math.min(index, bs.length - 1))])));
          focus(gone.id, gone.kind === "gift" ? "title" : "body");
        },
      });
    }
    if (before) focus(before.id, before.kind === "gift" && !before.body ? "title" : "body");
    else if (after) focus(after.id, "title", false);
    else setActiveId(null);
  };

  // The last block is the empty one waiting to be written in, which stays last.
  const canMove = (index: number, by: 1 | -1): boolean => {
    const to = seenFrom(index, by);
    return to >= 0 && to < blocks.length - 1;
  };
  const move = (index: number, by: 1 | -1) => {
    if (!canMove(index, by)) return;
    const to = seenFrom(index, by);
    setBlocks((bs) => {
      if (to < 0 || to >= bs.length) return bs;
      const next = [...bs];
      [next[index], next[to]] = [next[to], next[index]];
      return withDraft(next);
    });
  };

  // A gift that has reached the server may already have people getting it,
  // which its author can't be told. So it is never changed into a note where
  // it stands: the gift is taken off the list, to wait with the removed gifts
  // and everything that hangs off it, and a new note is written in its place.
  const [turning, setTurning] = useState<Block | null>(null);
  const isSavedGift = (id: string) => inFlight.current || (JSON.parse(sent.current) as Block[]).some((e) => e.id === id && e.kind === "gift");
  // There is no undoing this from the page afterwards. The note can be
  // edited straight away, and undoing would have to throw those words away;
  // the gift is with the removed gifts if it is wanted back.
  const turnIntoNote = (b: Block) => {
    const made: Block = { id: randomId(), kind: "note", title: "", body: [b.title, b.body].filter(Boolean).join("\n"), image: null };
    setBlocks((bs) => withDraft(bs.map((x) => (x.id === b.id ? made : x))));
    focus(made.id, "body");
  };
  const switchKind = (b: Block) => {
    if (b.kind === "gift") {
      if (isSavedGift(b.id)) setTurning(b);
      else turnIntoNote(b);
    } else {
      const [first, ...rest] = b.body.split("\n");
      change(b.id, { kind: "gift", title: first.trim(), body: rest.join("\n").trim() });
      focus(b.id, "title");
    }
  };

  /* ---------- pictures ---------- */

  const addPicture = async (id: string, file: Blob) => {
    if (offline) {
      change(id, { image: URL.createObjectURL(file) });
      return;
    }
    setBusyPicture(id);
    try {
      change(id, { image: await uploadPicture(file) });
    } catch (e) {
      onProblem(e instanceof Error ? e.message : "That picture couldn’t be added.");
    } finally {
      setBusyPicture(null);
    }
  };

  const choosePicture = (id: string) => {
    pictureFor.current = id;
    picker.current?.click();
  };

  const pastePicture = (b: Block) => (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith("image/"));
    if (!file || b.kind !== "gift") return;
    e.preventDefault();
    void addPicture(b.id, file);
  };

  /* ---------- keys ---------- */

  const keys = (b: Block, index: number, field: FieldName) => (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    if (e.nativeEvent.isComposing) return;
    const collapsed = el.selectionStart === el.selectionEnd;
    const atStart = collapsed && el.selectionStart === 0;
    const atEnd = collapsed && el.selectionStart === el.value.length;
    const isDraft = index === blocks.length - 1 && isBlank(b);

    if (e.key === "Enter" && !e.shiftKey) {
      if (field === "title") {
        // A title is one line. Enter goes on to the description.
        e.preventDefault();
        if (!isDraft) focus(b.id, "body");
        return;
      }
      // Enter on an empty last line ends this entry and starts the next. A note
      // is allowed one blank line, to start a new paragraph, and ends at a second.
      const lineIsEmpty = el.value === "" || el.value.endsWith("\n");
      const ends = b.kind === "note" ? el.value === "" || el.value.endsWith("\n\n") : lineIsEmpty;
      if (atEnd && ends) {
        e.preventDefault();
        if (el.value !== "") change(b.id, { body: el.value.replace(/\n+$/, "") });
        if (!(b.kind === "note" && isBlank(b))) continueBelow(index);
      }
      return;
    }
    if (e.key === "Backspace" && atStart) {
      if (field === "body" && b.kind === "gift" && b.body === "") {
        e.preventDefault();
        focus(b.id, "title");
      } else if (isBlank(b) && !isDraft) {
        e.preventDefault();
        remove(index);
      } else if (isDraft && step(el, -1)) {
        // Nothing here to delete: carry on up into the entry above, as in any page of text.
        e.preventDefault();
      }
      return;
    }
    if (e.key === "ArrowDown" && atEnd && step(el, 1)) e.preventDefault();
    if (e.key === "ArrowUp" && atStart && step(el, -1)) e.preventDefault();
  };

  return (
    <div ref={root} style={{ display: "contents" }}>
      {turning && (
        <Ask
          title="Turn this gift into a note?"
          yes="Make it a note"
          no="Keep it as a gift"
          onYes={() => {
            turnIntoNote(turning);
            setTurning(null);
          }}
          onNo={() => {
            focus(turning.id, "title");
            setTurning(null);
          }}
        >
          <p>That takes the gift off the list. Anyone who has already said they’re getting it may still see it.</p>
          <p>You’ll find it under Removed gifts if you want it back.</p>
        </Ask>
      )}
      <input
        ref={picker}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && pictureFor.current) void addPicture(pictureFor.current, file);
          e.target.value = "";
        }}
      />
      {blocks.map((b, index) => (
        <Fragment key={b.id}>
          <HiddenNotes count={runFrom(blocks, index, hiddenNote)} onShow={() => onShowNotes?.()} />
          <Row
            block={b}
            canMoveUp={canMove(index, -1)}
            canMoveDown={canMove(index, 1)}
            active={activeId === b.id}
            draft={index === blocks.length - 1 && isBlank(b)}
            hidden={hiddenNote(b)}
            busyPicture={busyPicture === b.id}
            allowNotes={allowNotes && !hideNotes}
            invitation={invitation}
            onActive={() => setActiveId(b.id)}
            onChange={(patch) => change(b.id, patch)}
            onKeys={(field) => keys(b, index, field)}
            onPaste={pastePicture(b)}
            onInsertAbove={() => insertAt(index)}
            onInsertBelow={() => continueBelow(index)}
            onRefocus={() => focus(b.id, b.kind === "gift" ? "title" : "body")}
            onMove={(by) => move(index, by)}
            onRemove={() => remove(index)}
            onSwitchKind={() => switchKind(b)}
            onChoosePicture={() => choosePicture(b.id)}
          />
        </Fragment>
      ))}
    </div>
  );
}

interface RowProps {
  block: Block;
  canMoveUp: boolean;
  canMoveDown: boolean;
  active: boolean;
  draft: boolean;
  hidden: boolean;
  busyPicture: boolean;
  allowNotes: boolean;
  invitation: string;
  onActive(): void;
  onChange(patch: Partial<Block>): void;
  onKeys(field: FieldName): (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onPaste(e: ClipboardEvent<HTMLTextAreaElement>): void;
  onInsertAbove(): void;
  onInsertBelow(): void;
  /** Puts the cursor back in this entry's text. */
  onRefocus(): void;
  onMove(by: 1 | -1): void;
  onRemove(): void;
  onSwitchKind(): void;
  onChoosePicture(): void;
}

/** One block being written. Laid out exactly as it will read, so nothing jumps when you stop typing. */
function Row(p: RowProps) {
  const { block: b, active, draft } = p;
  const { live, status } = useList();
  // Who is getting it, for a writer allowed to know. The words themselves are the editor's own.
  const known = status.get(b.id);
  const previews = usePreviews(extractLinks(b.body), live);
  const borrowable = b.kind === "gift" && !b.image ? previews.find((l) => l.image)?.image : undefined;
  const classes = ["entry", b.kind, active ? "is-active" : "", draft ? "is-draft" : "", p.hidden ? "is-hidden" : ""].filter(Boolean).join(" ");
  // The less common things to do to an entry, written out in words in its menu.
  const menu: MenuItem[] = [];
  if (b.kind === "gift") {
    menu.push({ label: p.busyPicture ? "Adding picture…" : b.image ? "Change picture" : "Add a picture", disabled: p.busyPicture, run: p.onChoosePicture });
    if (borrowable) menu.push({ label: "Use the link’s picture", run: () => p.onChange({ image: borrowable }) });
    if (b.image) menu.push({ label: "Remove picture", run: () => p.onChange({ image: null }) });
  }
  if (p.allowNotes) menu.push({ label: b.kind === "gift" ? "Make it a note" : "Make it a gift", run: p.onSwitchKind });

  // Keeps the cursor where it is when something in the margin is pressed.
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();

  return (
    <article id={`e-${b.id}`} data-block={b.id} className={classes} onFocus={p.onActive}>
      {!draft && (
        <button type="button" className="inserter" title="Add something here" aria-label="Add something above this" onMouseDown={keepFocus} onClick={p.onInsertAbove}>
          +
        </button>
      )}
      <div className="entry-main">
        {b.kind === "note" ? (
          <Text className="note-text" data-field="body" value={b.body} placeholder="Write a note…" aria-label="Note" maxLength={5000} onChange={(e) => p.onChange({ body: e.target.value })} onKeyDown={p.onKeys("body")} />
        ) : (
          <div className="entry-body">
            <div className="entry-text">
              <Text
                className="entry-title"
                data-field="title"
                value={b.title}
                placeholder={draft ? p.invitation : "What is it?"}
                aria-label={draft ? p.invitation : "Gift"}
                maxLength={300}
                onChange={(e) => p.onChange({ title: e.target.value.replace(/\s*\n\s*/g, " ") })}
                onKeyDown={p.onKeys("title")}
                onPaste={p.onPaste}
              />
              {!draft && (active || b.body !== "") && (
                <Text
                  className="entry-desc"
                  data-field="body"
                  value={b.body}
                  placeholder="Anything that helps: a size, a colour, a link…"
                  aria-label="Description"
                  maxLength={5000}
                  onChange={(e) => p.onChange({ body: e.target.value })}
                  onKeyDown={p.onKeys("body")}
                  onPaste={p.onPaste}
                />
              )}
              {draft && active && p.allowNotes && (
                <p className="draft-hint">
                  or{" "}
                  <button type="button" className="textbtn" onMouseDown={keepFocus} onClick={p.onSwitchKind}>
                    write a note instead
                  </button>
                </p>
              )}
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {b.image && <img className="entry-pic" src={b.image} alt="" referrerPolicy="no-referrer" />}
          </div>
        )}
        <LinkCards previews={previews} />
        {!draft && <GettingNotices entry={known} />}
        {!draft && b.kind === "gift" && <ChatMark entry={known} />}
      </div>
      {b.kind === "gift" && !draft ? <GettingAside entry={known} /> : <div className="entry-aside" />}
      {!draft && b.kind === "gift" && <ChatPanel entry={known} />}
      {active && !draft && (
        <div className="margin" onMouseDown={keepFocus}>
          <IconButton icon="up" label="Move up" disabled={!p.canMoveUp} onClick={() => p.onMove(-1)} />
          <IconButton icon="down" label="Move down" disabled={!p.canMoveDown} onClick={() => p.onMove(1)} />
          <IconButton icon="plus" label="Add one below" className="touch-only" onClick={p.onInsertBelow} />
          <MoreMenu items={menu} onLeave={p.onRefocus} />
          <IconButton icon="trash" label="Remove" className="danger" onClick={p.onRemove} />
        </div>
      )}
    </article>
  );
}
