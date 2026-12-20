"use client";

import { useState } from "react";
import { extractLinks, readable } from "@/lib/text";
import type { EntryView } from "@/lib/types";
import { ChatMark, ChatPanel } from "./Chat";
import { useList } from "./context";
import { Cheer } from "./Festive";
import { LinkCards, Prose, usePreviews } from "./Links";

/** How many names are shown on a gift before the rest are folded into "+N more". */
const NAMES_SHOWN = 3;

/** The right-hand column of a gift: who is getting it, and the way to say that you are. */
export function GettingAside({ entry }: { entry: EntryView | undefined }) {
  const { relation, actions, festive } = useList();
  const [showAll, setShowAll] = useState(false);
  // Set by saying "I'm getting this" here, so the moment is marked once and not on every visit.
  const [justSaid, setJustSaid] = useState(false);
  if (!relation.seesClaims || !entry || entry.kind !== "gift") return <div className="entry-aside" />;
  const people = entry.getting ?? [];
  // A long run of names is cut short so a popular gift stays compact. It is
  // only cut when that hides at least two: "+1 more" would take as much room
  // as the name it stood for. The viewer's own name is first, so never hidden.
  const crowded = people.length > NAMES_SHOWN + 1;
  const shown = crowded && !showAll ? people.slice(0, NAMES_SHOWN) : people;
  const hidden = people.slice(shown.length).map((p) => p.name);
  return (
    <div className="entry-aside">
      {people.length > 0 && <span className="by">Getting this</span>}
      {shown.map((person, i) =>
        entry.mine && i === 0 ? (
          // The way to change your mind stays beside your own name, however many others are listed.
          <span key={person.id} className="mine">
            <span className="tag me">You</span>
            {festive && justSaid && <Cheer onDone={() => setJustSaid(false)} />}
            <button type="button" className="textbtn reveal" onClick={() => actions.unclaim(entry.id)}>
              Not any more
            </button>
          </span>
        ) : (
          <span key={person.id} className="tag">
            {person.name}
          </span>
        ),
      )}
      {hidden.length > 0 && (
        <button type="button" className="tag more" title={hidden.join(", ")} aria-label={`${hidden.length} more: ${hidden.join(", ")}. Show them all.`} aria-expanded={false} onClick={() => setShowAll(true)}>
          +{hidden.length} more
        </button>
      )}
      {crowded && showAll && (
        <button type="button" className="tag more" aria-expanded onClick={() => setShowAll(false)}>
          Show fewer
        </button>
      )}
      {!entry.mine && relation.canClaim && !entry.removed && (
        <button
          type="button"
          className="btn pine reveal"
          onClick={() => {
            setJustSaid(true);
            actions.claim(entry.id);
          }}
        >
          {people.length > 0 ? "I’m getting this too" : "I’m getting this"}
        </button>
      )}
    </div>
  );
}

/** Notices for someone getting a gift that has since changed or gone. */
export function GettingNotices({ entry }: { entry: EntryView | undefined }) {
  const { actions } = useList();
  if (!entry?.mine) return null;
  if (entry.removed) {
    return (
      <p className="entry-flag">
        This was taken off the list after you said you’d get it.
        <button type="button" className="textbtn" onClick={() => actions.unclaim(entry.id)}>
          Let it go
        </button>
      </p>
    );
  }
  if (!entry.changed) return null;
  return (
    <p className="entry-flag">
      This was changed after you said you’d get it.
      <button type="button" className="textbtn" onClick={() => actions.seen(entry.id)}>
        OK, seen it
      </button>
    </p>
  );
}

/** A faint line standing where something has been hidden. It says what, and brings it back when pressed. */
export function HiddenLine({ label, title, onShow }: { label: string; title: string; onShow(): void }) {
  return (
    <button type="button" className="hidden-line" title={title} onClick={onShow}>
      <span>{label}</span>
    </button>
  );
}

/** Stands where notes have been hidden. */
export function HiddenNotes({ count, onShow }: { count: number; onShow(): void }) {
  if (count === 0) return null;
  return <HiddenLine label={count === 1 ? "1 note hidden" : `${count} notes hidden`} title="Show notes" onShow={onShow} />;
}

/** One entry as everyone but its writer sees it. */
export function Entry({ entry, hidden }: { entry: EntryView; hidden?: boolean }) {
  const { viewerId, live } = useList();
  const previews = usePreviews(extractLinks(entry.body), live);
  const classes = ["entry", entry.kind, entry.removed ? "is-removed" : "", hidden ? "is-hidden" : ""].filter(Boolean).join(" ");
  const body = readable(entry.body);
  return (
    <article id={`e-${entry.id}`} className={classes}>
      <div className="entry-main">
        {entry.suggestedBy && <p className="suggested">{entry.suggestedBy.id === viewerId ? "Your idea" : `${entry.suggestedBy.name}’s idea`}</p>}
        {entry.kind === "note" ? (
          body && (
            <p className="note-text">
              <Prose text={body} />
            </p>
          )
        ) : (
          <div className="entry-body">
            <div className="entry-text">
              {entry.title && <h2 className="entry-title">{entry.title}</h2>}
              {body && (
                <p className="entry-desc">
                  <Prose text={body} />
                </p>
              )}
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {entry.image && <img className="entry-pic" src={entry.image} alt="" loading="lazy" referrerPolicy="no-referrer" />}
          </div>
        )}
        <LinkCards previews={previews} />
        <GettingNotices entry={entry} />
        <ChatMark entry={entry} />
      </div>
      <GettingAside entry={entry} />
      <ChatPanel entry={entry} />
    </article>
  );
}
