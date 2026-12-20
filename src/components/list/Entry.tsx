"use client";

import { extractLinks, readable } from "@/lib/text";
import type { EntryView } from "@/lib/types";
import { ChatMark, ChatPanel } from "./Chat";
import { useList } from "./context";
import { LinkCards, Prose, usePreviews } from "./Links";

/** The right-hand column of a gift: who is getting it, and the way to say that you are. */
export function GettingAside({ entry }: { entry: EntryView | undefined }) {
  const { relation, actions } = useList();
  if (!relation.seesClaims || !entry || entry.kind !== "gift") return <div className="entry-aside" />;
  const people = entry.getting ?? [];
  return (
    <div className="entry-aside">
      {people.length > 0 && <span className="by">Getting this</span>}
      {people.map((person, i) => {
        const me = Boolean(entry.mine) && i === 0;
        return (
          <span key={person.id} className={me ? "tag me" : "tag"}>
            {me ? "You" : person.name}
          </span>
        );
      })}
      {entry.mine ? (
        <button type="button" className="textbtn reveal" onClick={() => actions.unclaim(entry.id)}>
          Not any more
        </button>
      ) : (
        relation.canClaim &&
        !entry.removed && (
          <button type="button" className="btn berry reveal" onClick={() => actions.claim(entry.id)}>
            {people.length > 0 ? "I’m getting this too" : "I’m getting this"}
          </button>
        )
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
