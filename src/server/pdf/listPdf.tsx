import { Document, Image, Link, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { findLinks, hostOf, readable } from "@/lib/text";
import type { EntryKind, PaperList } from "@/lib/types";
import type { Db } from "../db/types";
import { loadImage } from "../images";
import { SERIF, typeface } from "./fonts";
import { printable } from "./text";

// A list as a PDF, laid out here rather than printed from the web page, so
// that the file is the same whatever it was made on. It follows the look of
// the list page: one column, the same typeface, pictures to the right.

interface Picture {
  data: Buffer;
  format: "jpg" | "png";
}

interface Printed {
  kind: EntryKind;
  title: string;
  body: string;
  picture: Picture | null;
  links: { url: string; title: string; host: string }[];
}

const INK = "#25221c";
const TEXT = "#4a463e";
const MUTE = "#7a7366";
const PINE = "#2e5b45";

// A4, measured in points.
const SIDE = 86;
const COLUMN = 595.28 - SIDE * 2;
// The footer is placed from the top of the page. Placed from the bottom, the
// library loses track of the page number and draws it far off the sheet.
const FOOT_TOP = 795;
// A gift stays on one page unless it has more words than could fit on one.
const TOO_LONG_TO_KEEP_WHOLE = 1500;

const s = StyleSheet.create({
  page: { paddingTop: 64, paddingBottom: 72, paddingHorizontal: SIDE, fontFamily: SERIF, fontSize: 11, lineHeight: 1.5, color: INK },
  title: { fontSize: 26, lineHeight: 1.15, textAlign: "center" },
  headRule: { height: 0.75, marginTop: 16, marginHorizontal: 40, backgroundColor: INK },
  byline: { marginTop: 9, fontSize: 9, textAlign: "center", color: MUTE },
  list: { marginTop: 22 },
  gift: { flexDirection: "row", gap: 16, paddingVertical: 11 },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  name: { fontSize: 13.5, fontWeight: 600, lineHeight: 1.3 },
  desc: { marginTop: 3, color: TEXT },
  picture: { width: 118, height: 67, borderRadius: 9, objectFit: "cover" },
  note: { paddingVertical: 9, fontStyle: "italic", color: TEXT },
  inline: { color: TEXT },
  links: { marginTop: 5 },
  link: { fontSize: 9, lineHeight: 1.45, color: PINE, textDecoration: "none" },
  host: { color: MUTE },
  footTitle: { position: "absolute", top: FOOT_TOP, left: SIDE, width: COLUMN - 80, fontSize: 8.5, color: MUTE, maxLines: 1, textOverflow: "ellipsis" },
  footPage: { position: "absolute", top: FOOT_TOP, left: SIDE, width: COLUMN, fontSize: 8.5, textAlign: "right", color: MUTE },
});

const OWN_PICTURE = /^\/img\/([A-Za-z0-9_-]{10,40})$/;

/** A gift's picture, if it is one the PDF can hold: kept by this app, and a JPEG or PNG. */
async function pictureFor(db: Db, image: string | null): Promise<Picture | null> {
  const id = image?.match(OWN_PICTURE)?.[1];
  const stored = id ? await loadImage(db, id) : null;
  if (!stored) return null;
  const format = stored.mime === "image/jpeg" ? "jpg" : stored.mime === "image/png" ? "png" : null;
  return format && { data: Buffer.from(stored.bytes), format };
}

/** Words as written, with any web address shortened to the name of its site, as on the page. */
function prose(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let at = 0;
  for (const l of findLinks(text)) {
    parts.push(text.slice(at, l.start));
    parts.push(
      <Link key={l.start} src={l.url} style={s.inline}>
        {hostOf(l.url)}
      </Link>,
    );
    at = l.end;
  }
  parts.push(text.slice(at));
  return parts;
}

function Links({ links }: { links: Printed["links"] }) {
  if (links.length === 0) return null;
  return (
    <View style={s.links}>
      {links.map((l) => (
        <Link key={l.url} src={l.url} style={s.link}>
          {l.title || l.host}
          {l.title ? <Text style={s.host}>{`  ·  ${l.host}`}</Text> : null}
        </Link>
      ))}
    </View>
  );
}

function Entry({ entry }: { entry: Printed }) {
  if (entry.kind === "note") {
    return (
      <View style={s.note}>
        {entry.body ? <Text>{prose(entry.body)}</Text> : null}
        <Links links={entry.links} />
      </View>
    );
  }
  return (
    <View style={s.gift} wrap={entry.body.length > TOO_LONG_TO_KEEP_WHOLE}>
      <View style={s.words}>
        {entry.title ? <Text style={s.name}>{entry.title}</Text> : null}
        {entry.body ? <Text style={s.desc}>{prose(entry.body)}</Text> : null}
        <Links links={entry.links} />
      </View>
      {entry.picture ? <Image style={s.picture} src={entry.picture} /> : null}
    </View>
  );
}

/** The bytes of a PDF of the list, dated the day it is made. */
export async function listPdf(db: Db, paper: PaperList, today = new Date()): Promise<Buffer> {
  const { canPrint } = typeface();
  const clean = (text: string) => printable(text, canPrint);

  const entries: Printed[] = [];
  for (const e of paper.entries) {
    const printed: Printed = {
      kind: e.kind,
      title: clean(e.title),
      body: clean(readable(e.body)),
      picture: e.kind === "gift" ? await pictureFor(db, e.image) : null,
      links: e.links.map((l) => ({ url: l.url, title: clean(l.title ?? ""), host: l.host })),
    };
    // Something written only in emoji leaves nothing to print.
    if (printed.title || printed.body || printed.picture || printed.links.length) entries.push(printed);
  }

  const title = clean(paper.title);
  const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(today);
  const byline = `${paper.forSelf ? "A list by" : "Kept by"} ${clean(paper.author)} · as it stood on ${date}`;

  return renderToBuffer(
    <Document title={title} author={paper.author} language="en-GB">
      <Page size="A4" style={s.page}>
        <Text style={s.title}>{title}</Text>
        <View style={s.headRule} />
        <Text style={s.byline}>{byline}</Text>
        <View style={s.list}>
          {entries.map((entry, i) => (
            <Entry key={i} entry={entry} />
          ))}
        </View>
        <Text style={s.footTitle} fixed>
          {title}
        </Text>
        <Text style={s.footPage} fixed render={({ pageNumber, totalPages }) => (totalPages > 1 ? `Page ${pageNumber} of ${totalPages}` : "")} />
      </Page>
    </Document>,
  );
}
