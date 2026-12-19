"use client";

import { createContext, useContext } from "react";
import type { EntryView, Relation } from "@/lib/types";

export interface GiverActions {
  /** Say you are getting this. */
  claim(id: string): void;
  /** Say you are not getting it after all. */
  unclaim(id: string): void;
  /** You have read a gift that changed after you said you were getting it. */
  seen(id: string): void;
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
  actions: GiverActions;
  /** The latest known state of each entry beyond its words: who is getting it, and so on. */
  status: Map<string, EntryView>;
}

export const ListContext = createContext<ListContextValue | null>(null);

export function useList(): ListContextValue {
  const value = useContext(ListContext);
  if (!value) throw new Error("This part of the page must be inside a list.");
  return value;
}
