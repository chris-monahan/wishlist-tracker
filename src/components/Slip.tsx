import type { ReactNode } from "react";
import type { SessionUser } from "@/server/auth";
import { SiteStrip } from "./SiteStrip";

interface Props {
  user: SessionUser | null;
  title: string;
  /** A sentence under the title saying what the page is for. */
  lead?: ReactNode;
  /** A little more room, for pages with several parts. */
  wide?: boolean;
  /** Something for the very bottom of the page, below the panel. */
  foot?: ReactNode;
  children?: ReactNode;
}

/**
 * The look of every page that is not a list or the collection of lists:
 * signing in, your details, starting a list. A small panel on a darker
 * ground, in the plain type the site uses for its own voice, so it is never
 * mistaken for somebody's list.
 */
export function Slip({ user, title, lead, wide, foot, children }: Props) {
  return (
    <main className="ground footed">
      <SiteStrip user={user} />
      <section className={wide ? "slip wide" : "slip"}>
        <h1>{title}</h1>
        {lead && <p className="slip-lead">{lead}</p>}
        {children}
      </section>
      {foot}
    </main>
  );
}
