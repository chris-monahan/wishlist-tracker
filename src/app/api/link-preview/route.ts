import { extractLinks } from "@/lib/text";
import { endpoint, signedIn } from "@/server/http";
import { fetchPreview } from "@/server/links";
import { AppError } from "@/server/util";

// Looks at the page behind a link so it can be shown as a card. Only for
// people who are signed in, so the site can't be used to fetch pages for strangers.
export const GET = endpoint(async ({ req, db, user }) => {
  signedIn(user);
  const [url] = extractLinks(new URL(req.url).searchParams.get("url") ?? "", 1);
  if (!url) throw new AppError(400, "That isn’t a web address.");
  return fetchPreview(db, url);
});
