import { notFound } from "next/navigation";
import { ListDocument } from "@/components/list/ListDocument";
import { asDataUri, COFFEE_SVG, LAMP_SVG } from "@/lib/samples";
import { decorationsAreUp } from "@/lib/season";
import { extractLinks, hostOf } from "@/lib/text";
import type { ChatMessage, EntryView, LinkPreview, ListView, Person, Relation, Role } from "@/lib/types";

// Every combination of the parts an entry can have, shown in each way a list
// can be seen. Nothing here is real or saved: it is for checking by eye that
// each combination still looks right after a change to the design.
//
// It is a tool for whoever is working on the app, so it is only there on a
// development server. A built site answers as if the page did not exist.

export const metadata = { title: "Specimen" };

const coffee = asDataUri(COFFEE_SVG);
const lamp = asDataUri(LAMP_SVG);

const PREVIEWS: Record<string, Partial<LinkPreview>> = {
  "https://www.example.com/shop/a-thing": { title: "A thing, in blue", site: "Example Shop", image: coffee },
  "https://www.example.org/catalogue/item-42": { title: "Item 42 from a catalogue with a very long page title that will not fit on one line of a card" },
  "https://www.example.net/x": {},
  "https://www.example.com/lighting/desk-lamp": { title: "Desk lamp", image: lamp },
  "https://www.example.net/p/a-lightweight-waterproof-pair-of-overtrousers-in-black/307241/c382m8545324?size=medium": {},
};

const A = "https://www.example.com/shop/a-thing";
const B = "https://www.example.org/catalogue/item-42";
const C = "https://www.example.net/x";
const D = "https://www.example.com/lighting/desk-lamp";
const E = "https://www.example.net/p/a-lightweight-waterproof-pair-of-overtrousers-in-black/307241/c382m8545324?size=medium";
const SHORT = "A sentence or two about it. Size, colour, why it would be welcome.";
const LONG =
  "A much longer description, for the kind of person who writes three paragraphs about a pair of slippers.\n\nIt has a second paragraph, and it goes on for a while so that we can see how a tall block of text sits beside a picture and above its links.";

interface Part {
  kind?: "note";
  title?: string;
  body?: string;
  image?: string;
}

const PARTS: Part[] = [
  { title: "Only a title" },
  { title: "Title and description", body: SHORT },
  { title: "Title and picture", image: coffee },
  { title: "Title, description and picture", body: SHORT, image: lamp },
  { title: "Title and nothing but a link", body: A },
  { title: "Title, description and one link", body: `${SHORT} ${D}` },
  { title: "Title, description and several links", body: `${SHORT}\n${A}\n${B}\n${C}` },
  { title: "Title, picture and a link", body: B, image: coffee },
  { title: "Links whose pages gave no title", body: `${C}\n${E}` },
  { title: "Everything at once, with a long description", body: `${LONG}\n${A} or ${C}`, image: lamp },
  { title: "A very long title that runs on and on, to show how a heading wraps when someone gets carried away naming the thing they want" },
  { body: "A description with no title above it, which can happen if someone clears the first line." },
  { image: coffee },
  { kind: "note", body: "A note between gifts. It isn’t something to give; it’s just something the writer wanted to say." },
  { kind: "note", body: `A longer note, with a link in it (${D}) and a second paragraph.\n\nSmall things are best this year. We’re short on cupboards.` },
];

const me: Person = { id: "me", name: "Robin" };
const author: Person = { id: "author", name: "Alex" };
const other: Person = { id: "other", name: "Sam" };

/** Who is getting an entry, as the page is told it. */
type Getting = Pick<EntryView, "getting" | "mine" | "changed">;
const nobody: Getting = { getting: [], mine: false, changed: false };

function entries(prefix: string, getting: Record<number, Getting> = {}): EntryView[] {
  return PARTS.map((p, i) => {
    const body = p.body ?? "";
    return {
      id: `${prefix}-entry-${String(i).padStart(2, "0")}`,
      kind: p.kind ?? "gift",
      title: p.title ?? "",
      body,
      image: p.image ?? null,
      links: extractLinks(body).map((url) => ({ url, host: hostOf(url), title: null, site: null, image: null, fetched: true, ...PREVIEWS[url] })),
      ...(prefix === "own" || prefix === "visitor" || p.kind === "note" ? {} : { ...(getting[i] ?? nobody), chat: CHATTED[i] ?? { said: 0, newest: 0 } }),
    };
  });
}

const RELATIONS: Record<Exclude<Role, "none">, Relation> = {
  recipient: { role: "recipient", canEdit: true, seesClaims: false, canClaim: false, canSuggest: false },
  keeper: { role: "keeper", canEdit: true, seesClaims: true, canClaim: true, canSuggest: false },
  giver: { role: "giver", canEdit: false, seesClaims: true, canClaim: true, canSuggest: true },
  visitor: { role: "visitor", canEdit: false, seesClaims: false, canClaim: false, canSuggest: false },
};

const third: Person = { id: "third", name: "Bartholomew Featherstonehaugh" };
const byOther: Getting = { getting: [other], mine: false, changed: false };
const byMe: Getting = { getting: [me], mine: true, changed: false };
const crowd: Person[] = [other, third, { id: "fourth", name: "Jo" }, { id: "fifth", name: "Priya" }, { id: "sixth", name: "Tomasz" }, { id: "seventh", name: "Mei" }];
const GETTING: Record<number, Getting> = {
  // A crowd on the shortest gift there is, and one that includes the viewer on a gift with more to it.
  0: { getting: crowd, mine: false, changed: false },
  7: { getting: [me, ...crowd.slice(0, 5)], mine: true, changed: false },
  1: byOther,
  3: byMe,
  5: { getting: [me, other], mine: true, changed: false },
  6: { getting: [me], mine: true, changed: true },
  9: { getting: [other, third, { id: "fourth", name: "Jo" }], mine: false, changed: false },
};

/** Which sample gifts have something said about them: one with news, one already read. */
const CHATTED: Record<number, { said: number; newest: number }> = { 1: { said: 1, newest: 1 }, 5: { said: 3, newest: 0 } };

const said = (id: string, by: Person, body: string, minutesAgo: number): ChatMessage => ({ id, kind: "said", by, mine: by === me, body, at: Date.now() - minutesAgo * 60_000 });
const event = (id: string, by: Person, kind: "getting" | "not_getting", minutesAgo: number): ChatMessage => ({ id, kind, by, mine: by === me, body: "", at: Date.now() - minutesAgo * 60_000 });

/** Made-up conversations for the gifts above, keyed by the entry they belong to. */
function chats(prefix: string): Record<string, ChatMessage[]> {
  return {
    [`${prefix}-entry-01`]: [event("a1", other, "getting", 3000), said("a2", other, "Ordered it this morning. Should arrive by the 20th.", 2990)],
    [`${prefix}-entry-05`]: [
      event("b1", other, "getting", 5000),
      said("b2", other, "I’ll get the blue one unless anyone objects.", 4990),
      event("b3", third, "getting", 4000),
      event("b4", third, "not_getting", 3900),
      event("b5", me, "getting", 200),
      said("b6", me, "Then I’ll get the green, so they’re a pair.", 190),
      said("b7", other, "Perfect.\nShall we wrap them together?", 45),
    ],
  };
}

const idea = (prefix: string, n: number, by: Person, title: string, getting: Getting): EntryView => ({
  id: `${prefix}-idea-${n}`,
  kind: "gift",
  title,
  body: "An idea from someone other than the list’s writer.",
  image: null,
  links: [],
  ...getting,
  suggestedBy: by,
});

const removed = (prefix: string): EntryView => ({
  id: `${prefix}-removed-entry`,
  kind: "gift",
  title: "Something taken off the list after you said you’d get it",
  body: SHORT,
  image: null,
  links: [],
  ...byMe,
  removed: true,
});

const VIEWS: { label: string; view: ListView }[] = [
  {
    label: "Your own list, as you write it. Click into anything to change it.",
    view: { list: { id: "own", slug: "own", title: "Robin’s Christmas List", forSelf: true, author: me }, relation: RELATIONS.recipient, viewer: me, entries: entries("own"), ideas: [], lastVisit: 0, removedCount: 2 },
  },
  {
    label: "Someone else’s list, when you’re signed in",
    view: {
      list: { id: "giver", slug: "giver", title: "Alex’s Christmas List", forSelf: true, author },
      relation: RELATIONS.giver,
      viewer: me,
      entries: [...entries("giver", GETTING), removed("giver")],
      lastVisit: 0, removedCount: 0,
      ideas: [idea("giver", 1, other, "An idea Sam added", nobody), idea("giver", 2, other, "Another, which you’re getting", byMe), idea("giver", 3, me, "An idea you added yourself", nobody)],
    },
  },
  {
    label: "A list you keep for someone else",
    view: {
      list: { id: "keeper", slug: "keeper", title: "Xmas for the little one", forSelf: false, author: me },
      relation: RELATIONS.keeper,
      viewer: me,
      entries: entries("keeper", GETTING),
      lastVisit: 0, removedCount: 0,
      ideas: [idea("keeper", 1, other, "An idea Sam added", nobody)],
    },
  },
  {
    label: "A list someone else keeps for a third person",
    view: { list: { id: "kept", slug: "kept", title: "Birthday list for Grandad", forSelf: false, author }, relation: RELATIONS.giver, viewer: me, entries: entries("kept", GETTING).slice(0, 4), ideas: [], lastVisit: 0, removedCount: 0 },
  },
  {
    label: "Any list, when you’re not signed in",
    view: { list: { id: "visitor", slug: "visitor", title: "Alex’s Christmas List", forSelf: true, author }, relation: RELATIONS.visitor, viewer: null, entries: entries("visitor"), ideas: [], lastVisit: 0, removedCount: 0 },
  },
  {
    label: "A list with nothing on it yet, as its writer",
    view: { list: { id: "empty-own", slug: "empty-own", title: "Robin’s Birthday List", forSelf: true, author: me }, relation: RELATIONS.recipient, viewer: me, entries: [], ideas: [], lastVisit: 0, removedCount: 0 },
  },
  {
    label: "A list with nothing on it yet, signed in as someone else",
    view: { list: { id: "empty-giver", slug: "empty-giver", title: "Alex’s Birthday List", forSelf: true, author }, relation: RELATIONS.giver, viewer: me, entries: [], ideas: [], lastVisit: 0, removedCount: 0 },
  },
];

/**
 * The Christmas decorations follow the calendar here as they do on a real
 * list. `?season=christmas` puts them up and `?season=none` takes them down,
 * so that either can be worked on at any time of year.
 */
export default async function SpecimenPage({ searchParams }: { searchParams: Promise<{ season?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { season } = await searchParams;
  const festive = season === "christmas" || (season !== "none" && decorationsAreUp());
  return (
    <main>
      {VIEWS.map(({ label, view }) => (
        <div key={view.list.id}>
          <p className="spec-label">{label}</p>
          <ListDocument initial={view} festive={festive} offline sampleChats={chats(view.list.id)} />
        </div>
      ))}
    </main>
  );
}
