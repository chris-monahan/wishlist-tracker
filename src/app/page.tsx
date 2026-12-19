import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHead, SiteStrip } from "@/components/SiteStrip";
import { initials, readable } from "@/lib/text";
import type { ListSummary } from "@/lib/types";
import { needsSetup } from "@/server/auth";
import { getDb } from "@/server/db";
import { listsFor, searchFor } from "@/server/lists";
import { currentUser } from "@/server/session";

function count(n: number): string {
  return n === 0 ? "Nothing on it yet" : n === 1 ? "1 gift" : `${n} gifts`;
}

function ListCard({ list }: { list: ListSummary }) {
  return (
    <Link className="listcard" href={`/lists/${list.slug}`}>
      <span className="initials" aria-hidden="true">
        {initials(list.author.name)}
      </span>
      <span>
        <h3 className="listcard-title">{list.title}</h3>
        <p className="listcard-meta">
          {list.mine ? (list.forSelf ? "" : "Kept by you · ") : list.forSelf ? `${list.author.name} · ` : `Kept by ${list.author.name} · `}
          {count(list.gifts)}
        </p>
      </span>
    </Link>
  );
}

export default async function HomePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const db = await getDb();
  const user = await currentUser();
  if (!user) redirect((await needsSetup(db)) ? "/setup" : "/login");

  const q = ((await searchParams).q ?? "").trim();
  const lists = await listsFor(db, user.id);
  const hits = q ? await searchFor(db, user.id, q) : null;
  const mine = lists.filter((l) => l.mine);
  const others = lists.filter((l) => !l.mine);

  return (
    <main>
      <SiteStrip user={user} home={false} />
      <PageHead title="Wish lists" />
      <div className="browse">
        <form className="search" action="/" role="search">
          <input type="search" name="q" defaultValue={q} placeholder="Search every list…" aria-label="Search every list" maxLength={80} />
        </form>

        {hits ? (
          <div className="results">
            <p className="results-note">
              {hits.length === 0 ? `Nothing matches “${q}”.` : hits.length === 1 ? "One thing matches." : `${hits.length} things match.`} <Link href="/">Back to all lists</Link>
            </p>
            {hits.map((hit) => (
              <Link key={hit.id} className="result" href={`/lists/${hit.list.slug}#e-${hit.id}`}>
                {hit.title && <h3 className="result-title">{hit.title}</h3>}
                {readable(hit.body) && <p className="result-body">{readable(hit.body)}</p>}
                <p className="result-from">On {hit.list.title}</p>
              </Link>
            ))}
          </div>
        ) : (
          <>
            <h2 className="group-label">Yours</h2>
            <div className="cards">
              {mine.map((l) => (
                <ListCard key={l.slug} list={l} />
              ))}
              <Link className="listcard new" href="/new">
                Start another list
              </Link>
            </div>
            {others.length > 0 && (
              <>
                <h2 className="group-label">Everyone else’s</h2>
                <div className="cards">
                  {others.map((l) => (
                    <ListCard key={l.slug} list={l} />
                  ))}
                </div>
              </>
            )}
            {others.length === 0 && <p className="results-note" style={{ marginTop: 44 }}>Nobody else has joined yet.{user.isAdmin && <> The link to send them is in <Link href="/settings">your details</Link>.</>}</p>}
          </>
        )}
      </div>
    </main>
  );
}
