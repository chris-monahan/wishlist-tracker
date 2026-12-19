import { recordVisit } from "@/server/chat";
import { endpoint, jsonBody, signedIn } from "@/server/http";
import { buildView, deleteList, getListBySlug, renameList } from "@/server/lists";
import { AppError } from "@/server/util";

type Params = { slug: string };
const GONE = "That list isn’t here any more.";

export const GET = endpoint<Params>(async ({ params, db, user }) => {
  const list = await getListBySlug(db, params.slug);
  const view = list && (await buildView(db, list, user && { id: user.id, name: user.name }));
  if (!view) throw new AppError(404, GONE);
  // The page asks again every few seconds while it is open, which keeps this current.
  if (user && view.relation.seesClaims) await recordVisit(db, list!.id, user.id);
  return view;
});

export const PATCH = endpoint<Params>(async ({ req, params, db, user }) => {
  const list = await getListBySlug(db, params.slug);
  if (!list) throw new AppError(404, GONE);
  await renameList(db, list, signedIn(user).id, (await jsonBody(req)).title);
});

export const DELETE = endpoint<Params>(async ({ params, db, user }) => {
  const list = await getListBySlug(db, params.slug);
  if (!list) throw new AppError(404, GONE);
  await deleteList(db, list, signedIn(user).id);
});
