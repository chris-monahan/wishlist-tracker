import { ListDocument } from "@/components/list/ListDocument";
import { asDataUri, COFFEE_SVG, LAMP_SVG } from "@/lib/samples";
import { extractLinks, hostOf } from "@/lib/text";
import type { ClaimView, EntryView, LinkPreview, ListView, Person, Relation, Role } from "@/lib/types";

// Every combination of the parts an entry can have, shown in each way a list
// can be seen. Nothing here is real or saved: it is for checking by eye that
// each combination still looks right after a change to the design.

export const metadata = { title: "Specimen" };

const coffee = asDataUri(COFFEE_SVG);
const lamp = asDataUri(LAMP_SVG);

const PREVIEWS: Record<string, Partial<LinkPreview>> = {
  "https://www.example.com/shop/a-thing": { title: "A thing, in blue", site: "Example Shop", image: coffee },
  "https://www.example.org/catalogue/item-42": { title: "Item 42 from a catalogue with a very long page title that will not fit on one line of a card" },
  "https://www.example.net/x": {},
  "https://www.example.com/lighting/desk-lamp": { title: "Desk lamp", image: lamp },
};

const A = "https://www.example.com/shop/a-thing";
const B = "https://www.example.org/catalogue/item-42";
const C = "https://www.example.net/x";
const D = "https://www.example.com/lighting/desk-lamp";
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
  { title: "Everything at once, with a long description", body: `${LONG}\n${A} or ${C}`, image: lamp },
  { title: "A very long title that runs on and on, to show how a heading wraps when someone gets carried away naming the thing they want" },
  { body: "A description with no title above it, which can happen if someone clears the first line." },
  { image: coffee },
  { kind: "note", body: "A note between gifts. Nobody can claim it; it’s just something the writer wanted to say." },
  { kind: "note", body: `A longer note, with a link in it (${D}) and a second paragraph.\n\nSmall things are best this year. We’re short on cupboards.` },
];

const me: Person = { id: "me", name: "Robin" };
const author: Person = { id: "author", name: "Alex" };
const other: Person = { id: "other", name: "Sam" };

function entries(prefix: string, claims: Record<number, ClaimView> = {}): EntryView[] {
  return PARTS.map((p, i) => {
    const body = p.body ?? "";
    return {
      id: `${prefix}-entry-${String(i).padStart(2, "0")}`,
      kind: p.kind ?? "gift",
      title: p.title ?? "",
      body,
      image: p.image ?? null,
      links: extractLinks(body).map((url) => ({ url, host: hostOf(url), title: null, site: null, image: null, fetched: true, ...PREVIEWS[url] })),
      ...(prefix === "own" || prefix === "visitor" ? {} : { claim: claims[i] ?? null }),
    };
  });
}

const RELATIONS: Record<Exclude<Role, "none">, Relation> = {
  recipient: { role: "recipient", canEdit: true, seesClaims: false, canClaim: false, canSuggest: false },
  keeper: { role: "keeper", canEdit: true, seesClaims: true, canClaim: true, canSuggest: false },
  giver: { role: "giver", canEdit: false, seesClaims: true, canClaim: true, canSuggest: true },
  visitor: { role: "visitor", canEdit: false, seesClaims: false, canClaim: false, canSuggest: false },
};

const byOther: ClaimView = { by: other, mine: false, changed: false };
const byMe: ClaimView = { by: me, mine: true, changed: false };
const CLAIMS = { 1: byOther, 3: byMe, 6: { ...byMe, changed: true }, 9: { ...byOther, by: { id: "long", name: "Bartholomew Featherstonehaugh" } } };

const idea = (prefix: string, n: number, by: Person, title: string, claim: ClaimView | null): EntryView => ({
  id: `${prefix}-idea-${n}`,
  kind: "gift",
  title,
  body: "An idea from someone other than the list’s writer.",
  image: null,
  links: [],
  claim,
  suggestedBy: by,
});

const removed = (prefix: string): EntryView => ({
  id: `${prefix}-removed-entry`,
  kind: "gift",
  title: "Something taken off the list after being claimed",
  body: SHORT,
  image: null,
  links: [],
  claim: byMe,
  removed: true,
});

const VIEWS: { label: string; view: ListView }[] = [
  {
    label: "Your own list, as you write it. Click into anything to change it.",
    view: { list: { id: "own", slug: "own", title: "Robin’s Christmas List", forSelf: true, author: me }, relation: RELATIONS.recipient, viewer: me, entries: entries("own"), ideas: [] },
  },
  {
    label: "Someone else’s list, when you’re signed in",
    view: {
      list: { id: "giver", slug: "giver", title: "Alex’s Christmas List", forSelf: true, author },
      relation: RELATIONS.giver,
      viewer: me,
      entries: [...entries("giver", CLAIMS), removed("giver")],
      ideas: [idea("giver", 1, other, "An idea Sam added", null), idea("giver", 2, other, "Another, already claimed", byMe), idea("giver", 3, me, "An idea you added yourself", null)],
    },
  },
  {
    label: "A list you keep for someone else",
    view: {
      list: { id: "keeper", slug: "keeper", title: "Xmas for the little one", forSelf: false, author: me },
      relation: RELATIONS.keeper,
      viewer: me,
      entries: entries("keeper", CLAIMS),
      ideas: [idea("keeper", 1, other, "An idea Sam added", null)],
    },
  },
  {
    label: "A list someone else keeps for a third person",
    view: { list: { id: "kept", slug: "kept", title: "Birthday list for Grandad", forSelf: false, author }, relation: RELATIONS.giver, viewer: me, entries: entries("kept", CLAIMS).slice(0, 4), ideas: [] },
  },
  {
    label: "Any list, when you’re not signed in",
    view: { list: { id: "visitor", slug: "visitor", title: "Alex’s Christmas List", forSelf: true, author }, relation: RELATIONS.visitor, viewer: null, entries: entries("visitor"), ideas: [] },
  },
  {
    label: "A list with nothing on it yet, as its writer",
    view: { list: { id: "empty-own", slug: "empty-own", title: "Robin’s Birthday List", forSelf: true, author: me }, relation: RELATIONS.recipient, viewer: me, entries: [], ideas: [] },
  },
  {
    label: "A list with nothing on it yet, signed in as someone else",
    view: { list: { id: "empty-giver", slug: "empty-giver", title: "Alex’s Birthday List", forSelf: true, author }, relation: RELATIONS.giver, viewer: me, entries: [], ideas: [] },
  },
];

export default function SpecimenPage() {
  return (
    <main>
      {VIEWS.map(({ label, view }) => (
        <div key={view.list.id}>
          <p className="spec-label">{label}</p>
          <ListDocument initial={view} offline />
        </div>
      ))}
    </main>
  );
}
