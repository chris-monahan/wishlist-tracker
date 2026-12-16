# Previous examples

Before this project began, eight attempts at the same idea were produced by
different AI models from a single sentence:

> I want a multi-user christmas gift list tracker. Think you can build that
> for me?

Most were made from that one prompt alone. A few were prompted further to
produce a more portable version of what the model had first built.

Each was impressive in its own way, and none was what the owner had in mind.
This document records what they were, what they shared, and what is worth
learning from them. Three are examined more closely in
[previous-examples-in-depth.md](previous-examples-in-depth.md). The design
this project follows instead is in [design.md](design.md).

The descriptions here come from reading each attempt's source. The three in
the in-depth document were also run and used.

## The eight attempts

| Attempt | Calls itself | What it is | How you get in | Built with |
| --- | --- | --- | --- | --- |
| Claude Opus | Christmas gift lists | One page: a banner, three tabs, a grid of cards, a budget per person | The account of the assistant product that hosts it | A single HTML file using its host's built-in storage |
| Claude Fable | Christmas gift lists | A "mail-order wish book": a side rail of people, items as plain rows | One shared passcode, then pick your name | Next.js and MySQL, with an in-memory option for local use |
| Gemini Carbon, first | HollyList | Groups with invite codes, a tab per member, stacked cards | Username and password | Next.js and Postgres, with a file-backed local store |
| Gemini Carbon, second | North Pole Lists | A profile picker with emoji avatars, a sidebar, stacked cards | Tap your profile; optional four-digit PIN | Next.js and MySQL |
| Gemini Neon | MerryList | Several pages: a dashboard of groups, a group page, a shopping list | Username and password; join a group by invite link | Next.js, SQLite locally or MySQL when hosted |
| GPT Astra | Hollylist | A gift-planning tracker under an illustrated winter scene | The account of the platform that hosts it | A web app built for its host's site platform |
| GPT Astra, standalone | Hollylist | The same interface repackaged as a portable desktop app | Passphrase accounts and single-use invitation codes | A bundled runtime with SQLite |
| GPT Sol | Hollylist. | One page: a photo banner, tabs, a "circle" of members | A private profile link, no password | Plain HTML and JavaScript, SQLite locally |

## What they have in common

**They get the core rule right.** In every attempt the person a list is for
does not see what has been claimed from it. The three examined in depth do
the hiding on the server, so the information never reaches that person's
browser. The single-page Claude Opus attempt hides it only in the page.

**The group comes first.** Each opens on a group, a dashboard or a picker of
people. A list is something you reach through the group it belongs to. In
some, one person needs a separate list in every group they join.

**Nothing is visible without signing in.** None shows a real list to a
visitor who is not logged in.

**A shopping workflow sits on top.** Every one adds a "bought" status and a
personal shopping page with counts or totals. Several go further: budgets, a
"wrapped" status, priority levels, a countdown to Christmas, gift categories,
a currency setting.

**Items are records with fields.** Price appears on every item and priority
on several. An item has at most one link. None has a picture.

**Adding and editing happens in a form.** Seven of the eight open a pop-up
dialog; one swaps the item for an inline form.

**They look alike.** Pine green and red on a cream or white background, with
serif headings. Only the two Claude attempts have a dark mode.

**They talk like products.** Several open with a pitch, give features brand
names ("Spoiler Shield", "Secret Shopper Mode", "Secret Elf"), and let
technical details leak into the interface, such as a badge naming the storage
mode or a card explaining how to connect a database.

## Why none of them fit

The owner's reaction to the group as a whole:

- They are **too busy**: "business app with Christmas sprinkles", "festive
  data-entry app".
- They behave like **product demos**, with promotional interface and jargon.
  This project is a useful tool for a close-knit group of people, not
  something being pitched.
- A list reads like a **database report**, and adding to it feels like
  **filling in a form**. It should feel like editing a document.
- **Groups and circles are too much.** The first version should have lists
  and gifts, and little else.

The Claude Fable attempt came closest in look and restraint. The others were
rejected mainly on feel, not on function.

## Ideas worth carrying forward

| Idea | Seen in |
| --- | --- |
| Claims are withheld on the server, so they never reach the browser of the person the list is for | Claude Fable, Gemini Carbon (second), Gemini Neon |
| Only one person can claim an item, enforced by the database, and the one who loses is told | Claude Fable, Gemini Carbon (second), Gemini Neon |
| An item removed after someone claimed it stays visible to that person, marked as removed | Claude Opus, Claude Fable, Gemini Neon |
| Other people can add a surprise idea to your list that you cannot see | Claude Opus, Claude Fable, Gemini Carbon (second) |
| A list can be kept for someone who will not use the site, such as a child | Claude Opus, Claude Fable, GPT Astra |
| A claimer can leave a note for the other buyers | Gemini Carbon (second), Gemini Neon |
| Buyers can ask the list's owner a question about a gift without revealing who is asking | Gemini Neon |
| An invitation link still works if the person has to create an account first | Gemini Neon |
| Search | Gemini Neon, GPT Astra |
| A filter on a list (everything, still available, claimed by me) | Gemini Carbon (first and second), Gemini Neon |
| One view showing everyone's lists at once | Gemini Carbon (second), as its profile picker |
| People shown by their initials | Gemini Neon |
| Other people's changes appear without reloading | Claude Opus, Claude Fable |
| A local database for development that can be swapped for a hosted one | Gemini Neon |
| Plain wording that says what is private, in place of a branded feature name | Claude Fable |

## Things to avoid

- **A group as the container for lists.** It forces a hierarchy and
  duplicates a person's list across groups.
- **Identity on trust.** Picking your name from a list, or tapping a profile
  with no PIN, lets the list's owner look at their own claims by choosing
  someone else.
- **Forms in pop-ups** for adding and editing.
- **Features that turn a wish list into a shopping tracker**: budgets,
  bought and wrapped statuses, totals, priorities.
- **Promotional copy, branded feature names and technical wording** in the
  interface.
- **Christmas emoji as people's icons.**
- **Reloading the whole page after each action**, which loses the reader's
  place.
- **Secrets with built-in fallback values**, which leave an installation
  forgeable if the real value is never set.
