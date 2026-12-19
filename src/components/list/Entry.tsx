"use client";

import { extractLinks, readable } from "@/lib/text";
import type { ClaimView, EntryView, Relation } from "@/lib/types";
import { LinkCards, Prose, usePreviews } from "./Links";

export interface ClaimActions {
  claim(id: string): void;
  unclaim(id: string): void;
  /** The claimer has read a gift that changed after they claimed it. */
  seen(id: string): void;
}

/** The right-hand column of a gift: who has claimed it, or the way to claim it. */
export function ClaimAside({ id, claim, relation, actions }: { id: string; claim: ClaimView | null | undefined; relation: Relation; actions: ClaimActions }) {
  if (!relation.seesClaims) return <div className="entry-aside" />;
  if (!claim) {
    return (
      <div className="entry-aside">
        {relation.canClaim && (
          <button type="button" className="btn berry reveal" onClick={() => actions.claim(id)}>
            Claim this
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="entry-aside">
      <span className="by">Claimed by</span>
      <span className={claim.mine ? "tag me" : "tag"}>{claim.mine ? "You" : claim.by.name}</span>
      {claim.mine && (
        <button type="button" className="textbtn reveal" onClick={() => actions.unclaim(id)}>
          Unclaim
        </button>
      )}
    </div>
  );
}

/** Notices for the person who claimed a gift that has since changed or gone. */
export function ClaimNotices({ id, claim, removed, actions }: { id: string; claim: ClaimView | null | undefined; removed?: boolean; actions: ClaimActions }) {
  if (!claim?.mine) return null;
  if (removed) {
    return (
      <p className="entry-flag">
        This was taken off the list after you claimed it.
        <button type="button" className="textbtn" onClick={() => actions.unclaim(id)}>
          Let it go
        </button>
      </p>
    );
  }
  if (!claim.changed) return null;
  return (
    <p className="entry-flag">
      This was changed after you claimed it.
      <button type="button" className="textbtn" onClick={() => actions.seen(id)}>
        OK, seen it
      </button>
    </p>
  );
}

interface Props {
  entry: EntryView;
  relation: Relation;
  /** The viewer's own id, to tell their ideas from other people's. */
  viewerId: string | null;
  /** Whether links not yet looked at may be looked up now. */
  live: boolean;
  hidden?: boolean;
  actions: ClaimActions;
}

/** One entry as everyone but its writer sees it. */
export function Entry({ entry, relation, viewerId, live, hidden, actions }: Props) {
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
        <ClaimNotices id={entry.id} claim={entry.claim} removed={entry.removed} actions={actions} />
      </div>
      {entry.kind === "gift" ? <ClaimAside id={entry.id} claim={entry.claim} relation={relation} actions={actions} /> : <div className="entry-aside" />}
    </article>
  );
}
