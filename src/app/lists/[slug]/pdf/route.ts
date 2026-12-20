import { slugify } from "@/lib/text";
import { endpoint } from "@/server/http";
import { getListBySlug, paperList } from "@/server/lists";
import { listPdf } from "@/server/pdf/listPdf";
import { AppError } from "@/server/util";

export const GET = endpoint<{ slug: string }>(async ({ params, db, user }) => {
  const list = await getListBySlug(db, params.slug);
  const paper = list && (await paperList(db, list, user?.id ?? null));
  if (!paper) throw new AppError(404, "That list isn’t here any more.");
  const bytes = await listPdf(db, paper);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${slugify(paper.title) || "list"}.pdf"`,
      // Made afresh each time, since the list may have changed.
      "cache-control": "private, no-store",
    },
  });
});
