import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListDocument } from "@/components/list/ListDocument";
import { SiteStrip } from "@/components/SiteStrip";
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
  return (
    <main>
      <SiteStrip user={user} signInTo={`/lists/${slug}`} />
      <ListDocument key={user?.id ?? "visitor"} initial={view} />
    </main>
  );
}
