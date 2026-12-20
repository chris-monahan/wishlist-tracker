import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ListDocument } from "@/components/list/ListDocument";
import { SiteStrip } from "@/components/SiteStrip";
import { decorationsAreUp } from "@/lib/season";
import { asTextSize, TEXT_SIZE_COOKIE } from "@/lib/textSize";
import { recordVisit } from "@/server/chat";
import { getDb } from "@/server/db";
import { buildView, getListBySlug } from "@/server/lists";
import { currentUser } from "@/server/session";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const list = await getListBySlug(await getDb(), (await params).slug);
  return { title: list?.title ?? "Not found" };
}

export default async function ListPage({ params }: Props) {
  const { slug } = await params;
  const db = await getDb();
  const user = await currentUser();
  const list = await getListBySlug(db, slug);
  const view = list && (await buildView(db, list, user && { id: user.id, name: user.name }));
  if (!view) notFound();
  // Recorded after the view is built, so the view can say what is new since last time.
  if (user && view.relation.seesClaims) await recordVisit(db, list!.id, user.id);
  return (
    <main>
      <SiteStrip user={user} signInTo={`/lists/${slug}`} />
      <ListDocument key={user?.id ?? "visitor"} initial={view} textSize={asTextSize((await cookies()).get(TEXT_SIZE_COOKIE)?.value)} festive={decorationsAreUp()} />
    </main>
  );
}
