"use client";

import { createContext, useContext } from "react";
import type { TextSize } from "@/lib/textSize";
import type { ChatMessage, EntryView, Relation } from "@/lib/types";

export interface GiverActions {
  /** Say you are getting this. */
  claim(id: string): void;
  /** Say you are not getting it after all. */
  unclaim(id: string): void;
  /** You have read a gift that changed after you said you were getting it. */
  seen(id: string): void;
}

/** Which secret chat is open on the page, and what the viewer has already seen of each. */
export interface ChatState {
  /** The gift whose chat is open. Only one is open at a time. */
  open: string | null;
  toggle(id: string): void;
  close(): void;
  /**
   * Whether the open chat has been moved out to the pane at the side of the
   * page. It always opens under its gift first.
   */
  atSide: boolean;
  setAtSide(atSide: boolean): void;
  /** What has been typed but not sent in each chat, kept while the chat is closed. */
  unsent: Map<string, string>;
  /** The chat whose text box should take the cursor, if any. */
  focus: string | null;
  /** When the viewer last looked at this list before now. Anything later is new to them. */
  since: number;
  /** For each chat opened on this page, the newest message seen there. */
  readUpTo: Map<string, number>;
  markRead(id: string, newest: number): void;
  /** Made-up conversations, used only when the list is being shown off. */
  samples: Record<string, ChatMessage[]>;
}

/** What every part of a list page needs to know about the list and the person looking at it. */
export interface ListContextValue {
  relation: Relation;
  viewerId: string | null;
  /** The name of the person who wrote the list. */
  author: string;
  /** The author wrote it for themselves, so who is getting what is kept from them. */
  forSelf: boolean;
  /** Whether links not yet looked at may be looked up now. */
  live: boolean;
  /** Nothing leaves the page: the list is being shown off with made-up content. */
  offline: boolean;
  /** The Christmas decorations are up. */
  festive: boolean;
  /** The size of type the reader has chosen. A box that fits its words has to fit them again when this changes. */
  textSize: TextSize;
  actions: GiverActions;
  chat: ChatState;
  /** Asks the server for the list again, after doing something others should see. */
  refresh(): Promise<void>;
  /**
   * Everything on the page that saves what is typed into it. Each answers,
   * when asked, once its latest words are saved, or with false if they
   * can't be just now.
   */
  savers: Set<() => Promise<boolean>>;
  /** The latest known state of each entry beyond its words: who is getting it, and so on. */
  status: Map<string, EntryView>;
}

export const ListContext = createContext<ListContextValue | null>(null);

export function useList(): ListContextValue {
  const value = useContext(ListContext);
  if (!value) throw new Error("This part of the page must be inside a list.");
  return value;
}
