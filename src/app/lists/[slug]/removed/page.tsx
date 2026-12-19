import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { restoreEntryAction } from "@/app/actions";
import { SiteStrip } from "@/components/SiteStrip";
import { readable } from "@/lib/text";
import { relationTo } from "@/server/access";
import { getDb } from "@/server/db";
import { getListBySlug, removedGifts } from "@/server/lists";
import { currentUser } from "@/server/session";

export const metadata = { title: "Removed gifts" };

/** Where the gifts an author has taken off a list wait, in case they are wanted back. */
export default async function RemovedPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/lists/${slug}/removed`)}`);
  const db = await getDb();
  const list = await getListBySlug(db, slug);
  if (!list || !(await relationTo(db, list, user.id)).canEdit) notFound();
  const gifts = await removedGifts(db, list, user.id);
  const back = `/lists/${slug}`;

  return (
    <main>
      <SiteStrip user={user} />
      <p className="banner">
        These have been taken off <Link href={back}>{list.title}</Link>. Nobody else can see this page.
      </p>
      <header className="head">
        <h1>Removed gifts</h1>
        <div className="head-rule" />
        <p className="byline">Put one back and it returns to the list, where it was.</p>
        <p className="byline">For now, a removed gift can’t be deleted completely. That will come in a later version.</p>
      </header>
      <section className="doc set-aside" aria-label="Removed gifts">
        {gifts.map((gift) => (
          <article key={gift.id} className="entry gift">
            <div className="entry-main">
              <div className="entry-body">
                <div className="entry-text">
                  {gift.title && <h2 className="entry-title">{gift.title}</h2>}
                  {readable(gift.body) && <p className="entry-desc">{readable(gift.body)}</p>}
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {gift.image && <img className="entry-pic" src={gift.image} alt="" loading="lazy" referrerPolicy="no-referrer" />}
              </div>
            </div>
            <form className="entry-aside" action={restoreEntryAction.bind(null, slug, gift.id)}>
              <button className="btn">Put back</button>
            </form>
          </article>
        ))}
        {gifts.length === 0 && <p className="empty">Nothing is waiting here.</p>}
        <p className="empty" style={{ fontStyle: "normal" }}>
          <Link className="textbtn" href={back}>
            ← Back to the list
          </Link>
        </p>
      </section>
    </main>
  );
}
