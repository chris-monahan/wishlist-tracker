import { endpoint, jsonBody, signedIn } from "@/server/http";
import { getListBySlug, saveEntries } from "@/server/lists";
import { AppError } from "@/server/util";

export const PUT = endpoint<{ slug: string }>(async ({ req, params, db, user }) => {
  const me = signedIn(user);
  const list = await getListBySlug(db, params.slug);
  if (!list) throw new AppError(404, "That list isn’t here any more.");
  const body = await jsonBody(req);
  return saveEntries(db, list, me.id, body.scope === "ideas" ? "ideas" : "list", body.entries);
});
