import { endpoint, signedIn } from "@/server/http";
import { saveImage } from "@/server/images";
import { AppError } from "@/server/util";

export const POST = endpoint(async ({ req, db, user }) => {
  const me = signedIn(user);
  if (Number(req.headers.get("content-length") ?? 0) > 2_000_000) throw new AppError(413, "That picture is too large.");
  const bytes = new Uint8Array(await req.arrayBuffer());
  return { image: await saveImage(db, me.id, bytes) };
});
