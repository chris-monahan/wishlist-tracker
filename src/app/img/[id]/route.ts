import { ID_PATTERN } from "@/lib/text";
import { getDb } from "@/server/db";
import { loadImage } from "@/server/images";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  const image = ID_PATTERN.test(id) ? await loadImage(await getDb(), id) : null;
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(image.bytes), {
    headers: {
      "content-type": image.mime,
      // A picture never changes once stored; a new picture gets a new address.
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}
