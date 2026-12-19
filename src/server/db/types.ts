import type { Kysely, Transaction } from "kysely";

// Every id is a short random string made by the app, every time is a count of
// milliseconds, and every yes/no is 0 or 1. Keeping to those three shapes is
// what lets one set of queries run unchanged on SQLite and on MySQL.

export interface UsersTable {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  is_admin: number;
  created_at: number;
}

export interface SessionsTable {
  /** SHA-256 of the token held in the cookie. */
  id: string;
  user_id: string;
  expires_at: number;
  created_at: number;
}

export interface PasswordResetsTable {
  /** SHA-256 of the token in the emailed link. */
  id: string;
  user_id: string;
  expires_at: number;
}

/** One row per sign-in or reset attempt, counted to slow down guessing. */
export interface AttemptsTable {
  id: string;
  bucket: string;
  at: number;
}

/** A named set of people, used only as shorthand when sharing a list. */
export interface GroupsTable {
  id: string;
  name: string;
  /** 1 for the built-in group that holds everyone who has joined. */
  is_everyone: number;
  created_at: number;
}

export interface GroupMembersTable {
  group_id: string;
  user_id: string;
  joined_at: number;
}

/** A link that lets its holder create an account and join a group. */
export interface InvitesTable {
  token: string;
  group_id: string;
  created_by: string;
  created_at: number;
  revoked_at: number | null;
}

export interface ListsTable {
  id: string;
  slug: string;
  title: string;
  author_id: string;
  /** 1 when the author is the person the gifts are for, so claims are kept from them. */
  for_self: number;
  /** 1 when anyone holding the address may read the list without signing in. */
  link_access: number;
  created_at: number;
  updated_at: number;
}

/** Who a list is shared with: a person or a group. */
export interface ListAccessTable {
  list_id: string;
  grantee_type: "user" | "group";
  grantee_id: string;
}

export interface EntriesTable {
  id: string;
  list_id: string;
  kind: "gift" | "note";
  position: number;
  title: string;
  body: string;
  /** A picture: either one of our own image addresses or a remote one. */
  image: string | null;
  added_by: string;
  /** 1 for an idea added by someone other than the author, hidden from a list's recipient. */
  suggestion: number;
  /** Set when an entry has been taken off its list but is being kept, so it can be put back. */
  removed_at: number | null;
  /** Changes only when the words or picture change, not when entries are reordered. */
  content_at: number;
  created_at: number;
}

/** One person saying they are getting one entry. Several people may say so about the same entry. */
export interface ClaimsTable {
  entry_id: string;
  user_id: string;
  created_at: number;
  /** The entry's content_at this person has most recently seen. */
  seen_content_at: number;
}

/**
 * One line of the secret chat on a gift. "said" is something a person typed.
 * The other two kinds are written by the app when someone says they are
 * getting the gift, or changes their mind.
 */
export interface MessagesTable {
  id: string;
  entry_id: string;
  user_id: string;
  kind: "said" | "getting" | "not_getting";
  body: string;
  created_at: number;
}

/** When each person last looked at each list, so what has been said since can be pointed out. */
export interface ListVisitsTable {
  list_id: string;
  user_id: string;
  seen_at: number;
}

export interface ImagesTable {
  id: string;
  mime: string;
  bytes: Uint8Array;
  owner_id: string;
  created_at: number;
}

export interface LinkPreviewsTable {
  /** SHA-256 of the address. */
  id: string;
  url: string;
  title: string | null;
  site: string | null;
  image: string | null;
  fetched_at: number;
}

export interface MetaTable {
  k: string;
  v: string;
}

export interface Database {
  users: UsersTable;
  sessions: SessionsTable;
  password_resets: PasswordResetsTable;
  attempts: AttemptsTable;
  groups: GroupsTable;
  group_members: GroupMembersTable;
  invites: InvitesTable;
  lists: ListsTable;
  list_access: ListAccessTable;
  entries: EntriesTable;
  claims: ClaimsTable;
  messages: MessagesTable;
  list_visits: ListVisitsTable;
  images: ImagesTable;
  link_previews: LinkPreviewsTable;
  meta: MetaTable;
}

export type Db = Kysely<Database>;
export type Trx = Transaction<Database>;
export type Dialect = "sqlite" | "mysql";
