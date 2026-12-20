import type { Relation } from "@/lib/types";
import type { Db, EntriesTable, ListsTable, Trx } from "./db/types";

// The one place that decides what a viewer is to a list. Pages and rules ask
// for a Relation and branch on it; nothing else compares ids to decide access.

type ListFacts = Pick<ListsTable, "author_id" | "for_self" | "link_access">;

const NONE: Relation = { role: "none", canEdit: false, seesClaims: false, canClaim: false, canSuggest: false };

/**
 * @param shared whether the list has been shared with this viewer, directly or through a group.
 */
export function relationFor(list: ListFacts, viewerId: string | null, shared: boolean): Relation {
  if (viewerId != null && viewerId === list.author_id) {
    // The author's own standing comes first and always wins. The author of a
    // list that is for themselves must never be treated as a giver, even
    // though the list is also shared with a group they belong to.
    if (list.for_self) return { role: "recipient", canEdit: true, seesClaims: false, canClaim: false, canSuggest: false };
    return { role: "keeper", canEdit: true, seesClaims: true, canClaim: true, canSuggest: false };
  }
  if (viewerId != null && shared) return { role: "giver", canEdit: false, seesClaims: true, canClaim: true, canSuggest: true };
  if (list.link_access) return { role: "visitor", canEdit: false, seesClaims: false, canClaim: false, canSuggest: false };
  return NONE;
}

/**
 * Whether something taken off a list is still in front of this viewer. It
 * lives on only for the people getting it. Whoever took it off is not among
 * them, even if they had said they were getting it: for a list's own gift
 * that is the list's author, who finds it with the removed gifts instead,
 * and for an idea, the person who added it. The list and the secret chat
 * both ask here, so neither shows what the other hides.
 */
export function seesRemoved(entry: Pick<EntriesTable, "suggestion" | "added_by">, relation: Relation, viewerId: string | null, getting: boolean): boolean {
  const tookItOff = entry.suggestion ? entry.added_by === viewerId : relation.canEdit;
  return !tookItOff && getting;
}

export async function isSharedWith(db: Db | Trx, listId: string, userId: string): Promise<boolean> {
  const row = await db
    .selectFrom("list_access")
    .select("list_id")
    .where("list_id", "=", listId)
    .where((eb) =>
      eb.or([
        eb.and([eb("grantee_type", "=", "user"), eb("grantee_id", "=", userId)]),
        eb.and([
          eb("grantee_type", "=", "group"),
          eb("grantee_id", "in", eb.selectFrom("group_members").select("group_id").where("user_id", "=", userId)),
        ]),
      ]),
    )
    .executeTakeFirst();
  return row != null;
}

export async function relationTo(db: Db | Trx, list: ListFacts & { id: string }, viewerId: string | null): Promise<Relation> {
  const shared = viewerId != null && viewerId !== list.author_id ? await isSharedWith(db, list.id, viewerId) : false;
  return relationFor(list, viewerId, shared);
}

export async function everyoneGroupId(db: Db | Trx): Promise<string | null> {
  const row = await db.selectFrom("groups").select("id").where("is_everyone", "=", 1).executeTakeFirst();
  return row?.id ?? null;
}
