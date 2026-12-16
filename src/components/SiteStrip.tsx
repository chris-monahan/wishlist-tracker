import Link from "next/link";
import { initials } from "@/lib/text";
import type { SessionUser } from "@/server/auth";

/** The thin strip across the top: a way back to all the lists, and who you are. */
export function SiteStrip({ user, home = true, signInTo }: { user: SessionUser | null; home?: boolean; signInTo?: string }) {
  return (
    <header className="site">
      <span>{user && home && <Link href="/">← All lists</Link>}</span>
      {user ? (
        <Link href="/settings" className="who" title="Your details">
          {user.name}
          <span className="initials" aria-hidden="true">
            {initials(user.name)}
          </span>
        </Link>
      ) : signInTo ? (
        <Link href={`/login?next=${encodeURIComponent(signInTo)}`}>Sign in</Link>
      ) : (
        <span />
      )}
    </header>
  );
}

export function PageHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="head">
      <h1>{title}</h1>
      <div className="head-rule" />
      {children}
    </header>
  );
}
