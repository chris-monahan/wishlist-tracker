import Link from "next/link";
import { redirect } from "next/navigation";
import { Front } from "@/components/Front";
import { SiteStrip } from "@/components/SiteStrip";
import { VersionLine } from "@/components/VersionLine";
import { decorationsAreUp } from "@/lib/season";
import { initials, readable } from "@/lib/text";
import type { ListSummary } from "@/lib/types";
import { needsSetup } from "@/server/auth";
import { getDb } from "@/server/db";
import { listsFor, searchFor } from "@/server/lists";
import { currentUser } from "@/server/session";

function count(n: number): string {
  return n === 0 ? "Nothing on it yet" : n === 1 ? "1 gift" : `${n} gifts`;
}

/** A list shown as a small sheet of paper: its title and the first few things on it. */
function Sheet({ list }: { list: ListSummary }) {
  const whose = list.mine ? (list.forSelf ? "Yours" : "Kept by you") : list.forSelf ? list.author.name : `Kept by ${list.author.name}`;
  return (
    <Link className="sheet" href={`/lists/${list.slug}`}>
      <span className="sheet-page" aria-hidden="true">
        <span className="sheet-title">{list.title}</span>
        <span className="sheet-rule" />
        {list.preview.map((name, i) => (
          <span key={i} className="sheet-line">
            {name}
          </span>
        ))}
      </span>
      <span className="sheet-foot">
        <span className="initials" aria-hidden="true">
          {initials(list.author.name)}
        </span>
        <span>
          <b>{list.title}</b>
          <span>
            {whose} · {count(list.gifts)}
          </span>
        </span>
      </span>
    </Link>
  );
}

export default async function HomePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const db = await getDb();
  const user = await currentUser();
  if (!user) {
    if (await needsSetup(db)) redirect("/setup");
    return <Front festive={decorationsAreUp()} />;
  }

  const q = ((await searchParams).q ?? "").trim();
  const lists = await listsFor(db, user.id);
  const hits = q ? await searchFor(db, user.id, q) : null;
  const mine = lists.filter((l) => l.mine);
  const others = lists.filter((l) => !l.mine);

  return (
    <main className="footed">
      <SiteStrip user={user} home={false} />
      <div className="shelf">
        <header className="shelf-head">
          <h1>Wish lists</h1>
          <form className="search" action="/" role="search">
            <input type="search" name="q" defaultValue={q} placeholder="Search every list…" aria-label="Search every list" maxLength={80} />
          </form>
        </header>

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
            <div className="sheets">
              {mine.map((l) => (
                <Sheet key={l.slug} list={l} />
              ))}
              <Link className="sheet" href="/new">
                <span className="sheet-page blank">Start another list</span>
              </Link>
            </div>
            {others.length > 0 && (
              <>
                <h2 className="group-label">Everyone else’s</h2>
                <div className="sheets">
                  {others.map((l) => (
                    <Sheet key={l.slug} list={l} />
                  ))}
                </div>
              </>
            )}
            {others.length === 0 && (
              <p className="results-note" style={{ marginTop: 44, textAlign: "left" }}>
                Nobody else has joined yet.
                {user.isAdmin && (
                  <>
                    {" "}
                    The link to send them is in <Link href="/settings">your details</Link>.
                  </>
                )}
              </p>
            )}
          </>
        )}
      </div>
      <VersionLine />
    </main>
  );
}
