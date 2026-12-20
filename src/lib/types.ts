// What the server sends to the page. Everything here has already been
// filtered for the person looking: if a field is absent, they may not see it.

export type Role = "recipient" | "keeper" | "giver" | "visitor" | "none";

/** One viewer's standing on one list. Every permission decision reads from this. */
export interface Relation {
  role: Role;
  /** May change the list's own entries and title. */
  canEdit: boolean;
  /** May see who is getting what, and ideas added by others. */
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

export type EntryKind = "gift" | "note";

export interface EntryView {
  id: string;
  kind: EntryKind;
  title: string;
  body: string;
  image: string | null;
  links: LinkPreview[];
  /**
   * Everyone who has said they are getting this, the viewer first if they are
   * one of them. Absent for a viewer who may not know.
   */
  getting?: Person[];
  /** The viewer is one of the people getting it. */
  mine?: boolean;
  /** The entry's words or picture changed after the viewer said they were getting it. */
  changed?: boolean;
  /** The secret chat on this gift, in brief. Absent for a viewer who may not know of it. */
  chat?: ChatSummary;
  /** Present on an idea added by someone other than the list's author. */
  suggestedBy?: Person;
  /** Taken off the list while this viewer was getting it. */
  removed?: boolean;
}

export interface ChatSummary {
  /** How many things people have typed there. */
  said: number;
  /** When someone other than the viewer last typed something there, or 0. */
  newest: number;
}

export interface ChatMessage {
  id: string;
  /** "said" was typed by a person; the others are written when someone starts or stops getting the gift. */
  kind: "said" | "getting" | "not_getting";
  by: Person;
  mine: boolean;
  body: string;
  at: number;
}

export interface ListSummary {
  slug: string;
  title: string;
  author: Person;
  forSelf: boolean;
  mine: boolean;
  gifts: number;
  /** The names of its first few gifts, to show it in miniature. */
  preview: string[];
}

export interface ListView {
  list: { id: string; slug: string; title: string; forSelf: boolean; author: Person };
  relation: Relation;
  viewer: Person | null;
  entries: EntryView[];
  /** Ideas added by others. Empty for anyone who may not see them. */
  ideas: EntryView[];
  /** When the viewer last looked at this list before now, or 0. */
  lastVisit: number;
  /** How many gifts the author has taken off the list and could put back. Zero for anyone else. */
  removedCount: number;
  /**
   * When the words of the list's own gifts and notes were last saved. Only for
   * someone who can edit it, and never moved by what others add or do, so it
   * gives nothing away about them.
   */
  savedAt?: number;
}

/** A list as it goes on paper: its own gifts and notes, the same for whoever asks. */
export interface PaperList {
  title: string;
  author: string;
  forSelf: boolean;
  entries: Pick<EntryView, "kind" | "title" | "body" | "image" | "links">[];
}

/** A gift taken off its list, as shown to the list's author. */
export interface RemovedGift {
  id: string;
  title: string;
  body: string;
  image: string | null;
}

/** What the page sends back when a list's entries are saved. */
export interface EntryDraft {
  id: string;
  kind: EntryKind;
  title: string;
  body: string;
  image: string | null;
}
