import Link from "next/link";
import { Holly } from "./list/Festive";
import { SiteStrip } from "./SiteStrip";

/** A sheet of paper with a list on it, drawn small: what the site keeps. */
function Sheet() {
  return (
    <svg viewBox="0 0 84 104" width="84" height="104" focusable="false">
      <rect x="0.5" y="0.5" width="83" height="103" rx="4" fill="var(--chip)" stroke="var(--chip-line)" />
      <path d="M25,20 H59" stroke="var(--ink)" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M20,29.5 H64" stroke="var(--ink)" strokeWidth="0.8" />
      <path d="M14,43 H58 M14,55 H49 M14,67 H62 M14,79 H43" stroke="var(--rule)" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/**
 * What someone who is not signed in finds at the site's address: what this
 * is, in a sentence, and the way in. It says no more than that, because the
 * site is for people who already know each other and has nothing to sell.
 */
export function Front({ festive }: { festive: boolean }) {
  return (
    <main>
      <SiteStrip user={null} />
      <div className="front">
        <div className="front-sheet" aria-hidden>
          <Sheet />
          {festive && <Holly />}
        </div>
        <h1>Wish lists</h1>
        <p className="front-lead">A small place for people who know each other to keep wish lists, and to quietly agree who is getting what.</p>
        <Link className="btn berry" href="/login">
          Sign in
        </Link>
        <p className="front-note">New here? Ask whoever told you about this for the link to join.</p>
      </div>
    </main>
  );
}
