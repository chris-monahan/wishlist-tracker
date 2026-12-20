import { jsonBody, upkeep } from "@/server/http";
import { restoreRemoved } from "@/server/upkeep";

// For whoever runs the site, to put back what someone removed. Sent as
// { "entity": "gifts" | "giftSuggestions", "user": "<their id or email address>" }.
export const POST = upkeep(["ADMIN_SECRET"], async ({ req, db }) => {
  const body = await jsonBody(req);
  return restoreRemoved(db, body.entity, body.user);
});
