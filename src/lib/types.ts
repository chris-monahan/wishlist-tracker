// What the server sends to the page. Everything here has already been
// filtered for the person looking: if a field is absent, they may not see it.

export type Role = "recipient" | "keeper" | "giver" | "visitor" | "none";

/** One viewer's standing on one list. Every permission decision reads from this. */
export interface Relation {
  role: Role;
  /** May change the list's own entries and title. */
  canEdit: boolean;
  /** May see who has claimed what, and ideas added by others. */
  seesClaims: boolean;
  canClaim: boolean;
  /** May add ideas of their own to the list. */
  canSuggest: boolean;
}

export interface Person {
  id: string;
  name: string;
}

export interface LinkPreview {
  url: string;
  host: string;
  title: string | null;
  site: string | null;
  image: string | null;
  /** False until the page behind the link has been looked at. */
  fetched: boolean;
}

export interface ClaimView {
  by: Person;
  mine: boolean;
  /** The entry's words or picture changed after this viewer claimed it. */
  changed: boolean;
}

export type EntryKind = "gift" | "note";

export interface EntryView {
  id: string;
  kind: EntryKind;
  title: string;
  body: string;
  image: string | null;
  links: LinkPreview[];
  claim?: ClaimView | null;
  /** Present on an idea added by someone other than the list's author. */
  suggestedBy?: Person;
  /** Taken off the list after this viewer claimed it. */
  removed?: boolean;
}

export interface ListSummary {
  slug: string;
  title: string;
  author: Person;
  forSelf: boolean;
  mine: boolean;
  gifts: number;
}

export interface ListView {
  list: { id: string; slug: string; title: string; forSelf: boolean; author: Person };
  relation: Relation;
  viewer: Person | null;
  entries: EntryView[];
  /** Ideas added by others. Empty for anyone who may not see them. */
  ideas: EntryView[];
}

/** What the page sends back when a list's entries are saved. */
export interface EntryDraft {
  id: string;
  kind: EntryKind;
  title: string;
  body: string;
  image: string | null;
}
