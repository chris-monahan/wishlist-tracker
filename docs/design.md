# Design

This document sets out what the wishlist app is for, how it should feel, and
the ideas it is built around. It stays at the level of intent. It does not
describe how anything is implemented.

It grew out of a rough concept sketch of one list in three states, and out
of studying eight earlier attempts at the same idea, which are recorded in
[previous-examples.md](previous-examples.md) and
[previous-examples-in-depth.md](previous-examples-in-depth.md).

## What this is

A small, well-made place for a close-knit group of people to keep wish
lists and to quietly agree who is getting what.

It begins as one person's Christmas list, shared with family. Others in the
family are encouraged to keep their own lists there too, and that is a
bonus, not the point.

It is a tool for people who know each other. It is not a product, and it
does not pitch itself.

## How it should feel

**A list is a document.** It reads like something a person wrote: a title,
then a column of things they would like, in their own words and their own
order. It is not a database report, a grid of cards or a dashboard.

**Adding to a list feels like writing.** You click where you want to write
and type. There are no forms to fill in and no dialogs to complete.

**Quiet.** The page shows the list. Controls appear when and where they are
needed, for the thing you are pointing at, and are otherwise out of the
way.

**Understated.** Festive, but not decorated. No emoji standing in for
people, no snow, no illustration competing with the words. Colour is used
sparingly and mostly to carry meaning.

**Plain-spoken.** The interface never advertises itself, never gives a
feature a brand name, and never uses technical language. Where something
needs explaining, such as what is hidden from whom, it is said once, in an
ordinary sentence.

**Basic but well made.** A small number of things, each done properly, over
a large number of things done adequately.

## The list

### What is in a list

A list has a title, an author, and a sequence of entries in the order the
author chose.

Most entries are **gifts**: things the list's recipient would like, and
which other people can say they are getting.

A gift has one required part and several optional ones:

- **A main line** saying what it is. This is the only thing a gift must
  have.
- **A description** in free text: sizes, colours, why they want it, where to
  find it.
- **One picture.**
- **Links.** Any link written in the description also appears beneath the
  gift as a small card: the linked page's title where it gives one, and
  the address in full where it does not.

A gift must look right with any combination of these: a bare line; a line
and a paragraph; a line and a picture; all of them with three links
underneath. No combination should look like a form with fields left empty.

Not everything on a list is a gift. People also want to write things that
nobody is going to give them: "I'm a medium in everything", "Please, nothing
that needs dusting", "For the kitchen:". These are **notes**, and they sit
in the same flow as the gifts. A note is free text and can run to several
paragraphs.

Because notes are the author's commentary and gifts are the substance,
anyone looking at a list that has notes can hide them. A faint line then
stands wherever notes were, saying how many are hidden there, and pressing
it brings them back.

Anyone can also choose how large a list's words are set: small, regular or
large. Some people want more of a list on the screen and some want it
easier to read, and neither should have to put up with the other's
choice. It is each reader's own, kept in their browser and applied to
every list they open. It changes the list itself; the head of the page,
where the choice is made, stays as it is.

### Writing and editing

The author edits a list in place. There is no separate editing mode.

Supporting controls float beside whatever is being edited, in the way
modern block-based document editors work. The ones used constantly, moving
an entry and removing it, are always at hand as small icons. The rest, such
as adding a picture or turning a gift into a note, sit behind a menu and are
written out in words there.

Removing is forgiving. Anything removed can be brought straight back, and a
removed gift is not destroyed at all: it waits on a page of its own, out of
the way, where the author can put it back on the list later. Notes are not
kept like this. They are paragraphs of a document, and a recycle bin for
paragraphs would be strange.

There is no button for saving. What is written is saved as it is written,
and a small panel in the corner of the screen says whether everything is
saved and when it last was. It floats there, clear of the page, so that
its words can change as often as they need to without anything on the page
moving. The time it gives is only ever the writer's own: it is not moved by
what anyone else adds to or does on the list.

The freedom is deliberate, and so are its limits. The author can write
freely and arrange entries freely, but cannot style text or build layouts.
Every list therefore looks like it belongs with every other.

Telling a gift from a note, at the moment of writing, is the hardest
interaction in the design. It should cost the author almost nothing to
choose, and nothing at all to change their mind while they are still
writing. It is the part most likely to be reworked, and it should stay easy
to rework.

Once a gift has been saved, someone may already be getting it, and its
author cannot be told whether anyone is. So turning a saved gift into a note
is treated as taking the gift off the list: the author is told so first, the
gift goes to wait with the other removed gifts, where it can be put back
with everyone who was getting it, and a new note is written in its place.
Anyone who was getting the gift is told it has gone, as for any other
removal. A note can be turned into a gift freely, since nothing hangs off a
note.

### Three ways of seeing a list

The same list looks slightly different depending on who is looking.

- **A visitor**, not signed in, sees the list as written and an invitation
  to sign in. They see nothing about who is getting what.
- **A giver**, signed in and looking at someone else's list, sees who is
  getting each gift, can say that they are getting one too, and can talk it
  over with the other givers.
- **The recipient**, looking at their own list, sees what they wrote and can
  change it. They see nothing about who is getting what.

### A list as a file

Anyone who can read a list can save it as a PDF, to keep or to print. A file
travels: it can be forwarded, left on a table, or end up in front of the
person the list is for. So the file is the same for whoever makes it, and
holds only what the author wrote: the gifts and the notes. It never says who
is getting what, and never includes other people's ideas or the secret chat.

The file is laid out for paper rather than printed from the web page, so it
comes out the same on every device. It keeps the typeface and single column
of the list page, keeps each gift whole on one page, and is dated the day it
was made.

Some things are left out because a PDF cannot hold them well:

- **Emoji**, and any other character the typeface has no shape for.
- **Pictures kept on other sites.** A gift's own uploaded picture is
  included; one borrowed from a link is not, and neither are the small
  pictures on link cards. Links are shown as their title and site.

## Saying what you're getting

A giver marks a gift to tell the others "I'm getting this".

**It is not a lock.** Any number of people can be getting the same gift.
Plenty of entries are meant that way ("Some books this year", "More board
games"), and two people may want to go in together on one large present.
What prevents an accidental duplicate is not being refused but being able
to see who else is already getting something. The rest is left to the
givers, who know each other.

**It shows who.** The names are the point. Knowing only that something is
spoken for tells you to choose something else. Knowing who lets you go
halves with them, buy the thing that goes with it, or ask them about it a
week before Christmas. Saying so by name is also a small promise made in
front of the family, which makes it less likely to be made lightly.

**It is always visible to givers,** not revealed on pointing, because people
scan a list to see what nobody has picked up yet. The control for saying so
is the opposite: it matters only for the gift you are looking at, so it
appears only there.

**Your own are marked as yours,** and that mark is where you change your
mind.

**The recipient never learns any of it.** Not who, not what, not how many.
Nothing they can see or do on their own list should let them work it out.

The app's own wording avoids "claim", which suggests that a gift has been
taken and is closed to others.

### The secret chat

Once several people can be getting the same thing, they need somewhere to
say which book, or to agree to share the cost. Each gift has a short run of
plain remarks between the givers, called the secret chat.

It is kept small on purpose: text, in order, and nothing else. It is folded
away beneath its gift so that a list still reads as a list, and on a gift
nobody has said anything about it stays out of sight until the gift is
pointed at.

Who is getting a gift does not live in the chat. It keeps its own standing
beside the gift, readable without opening anything. But starting to get
something, and deciding not to after all, are recorded in the chat as
lines of their own, so the conversation makes sense when read back.

It follows the same rule as who is getting what: the recipient never sees
it, or any sign of it.

When a gift is taken off a list, its chat goes with it. It stays open to the
people still getting the gift, who are the only ones the list still shows it
to, and is closed to everyone else. If the gift is put back, the chat is
there again for everyone, with nothing lost.

### Surprise ideas

A giver can add a gift to someone else's list. The recipient never sees it;
the other givers do, and can get it and talk about it like any other gift.
It is for the thing you know they would love and would never ask for. Like
everything else here it is understated: an ordinary gift, quietly marked as
someone's suggestion.

The ideas sit together after the list's own gifts, on a ground of their
own. A giver who would sooner not see them, to read the list as its writer
wrote it or to choose something without being steered, can fold them away.
Their heading stays, with a line saying how many are hidden, and pressing
that line brings them back. The choice is each reader's own and kept in
their browser, as with hidden notes.

Whoever added an idea can take it off again, and that takes them off it
too. If someone else is getting it, they are told it has gone and it stays
in front of them until they let go. Undoing the removal brings back the idea
with everyone who was getting it and everything said about it.

A removed idea is not deleted on the spot. It is kept out of sight for two
days, and only then deleted, by a clearing-out that runs once a day. The app
is small and among family, and it is better to err on the side of deleting
less. No page brings a removed idea back after its moment to undo has
passed, but whoever runs the site can put it back while it is still kept.

### Lists kept for someone else

A person can keep a list on behalf of someone who will not use the app
themselves, such as a small child. On such a list the author is not the one
being surprised, and can see who is getting what like any other giver.

This changes who knows what, so it is made plain to both sides. The author
is told, when choosing, what each kind of list will and will not show them.
And anyone picking something from such a list can see that its author is
able to see what they pick.

## Kinds of page

There are three kinds of page, and each looks like what it is. A fourth,
the front page, is only a door to them.

- **A list is a document.** A centred title over a rule, on paper, with the
  entries beneath. Only lists look like this, so the look itself says "this
  is somebody's list".
- **The home page is where the documents are kept.** It is plainer and
  left-aligned, and shows each list as a small sheet of paper carrying its
  title and its first few gifts.
- **Everything else is a slip.** Signing in, joining, your own details,
  starting a list: small panels on a darker ground, in the plain type the
  app uses when it is speaking for itself and not showing something a
  person wrote. They should never be mistaken for a list.
- **The front page is a door.** Someone who is not signed in and arrives at
  the site's address, and not at a list, finds one sentence saying what the
  place is and the way to sign in. It is there so that the address leads
  somewhere that explains itself, not to persuade anyone of anything: the
  people it is for were told about it by someone they know.

## People and lists

**The list is the basic unit.** A list is not something inside a family or
a group, and the design avoids any hierarchy of household, then person,
then list.

**A person can have several lists,** each with its own title and each
showing who wrote it: "Sandra's Xmas list", "Birthday List!", "Xmas for the
little one". A new list is given a sensible seasonal title to start with,
which the author can change.

**Each list has its own address,** which can be handed to anyone. Someone
with the address can read the list without an account. Lists are not
advertised to the outside world: you reach one by being given its address.

**Members can browse.** People who have joined can see all the lists
together in one place, each with its title and its author, shown by their
initials. This is a way of looking around, not a way of choosing who you
are.

**Joining is by a link.** One link, passed around the family, lets a person
create an account.

**Accounts are ordinary.** A person signs in with an email address and a
password, and has a name that others see. Email exists for one purpose
only, which is letting someone back in when they forget their password. The
app sends nothing else.

## Sharing, now and later

To begin with, one group of people uses the app, and everyone who has
joined can see everyone's lists and who is getting what. Nothing about sharing is shown,
because there is nothing to choose.

The intent for later is that a list's author chooses who can see it: named
individuals, or groups of people, or both. A list can be shared with people
outside any group. A group in this sense is a convenience for sharing with
several people at once. It does not own lists, and lists do not live inside
it.

The first version should behave as though that model were already in place
with a single choice made for everyone, so that offering the choice later
is a matter of revealing it.

## What is included

**At the heart of it**

- Lists as documents, with gifts and notes
- Lists readable by anyone with the address
- Saying what you're getting, with names, and with no limit on how many
  people can be getting the same gift
- A secret chat between givers on each gift
- Surprise ideas
- Lists kept for someone else
- Several lists per person
- A place for members to browse every list
- Reading a list with just its gifts
- Putting back a gift that was removed
- Saving a list as a PDF

**Wanted, after the heart of it works**

- Search across lists, for standing in a bookshop wondering who wanted
  books
- Asking a list's author a question about a gift without revealing who is
  asking
- A way to find what nobody is getting yet that still makes sense when a
  gift can be got by several people
- Deleting a removed gift for good

**Deliberately left out**

- Groups or circles as something people see and manage
- Budgets, prices as a required field, and spending totals
- "Bought" and "wrapped" statuses, and a shopping tracker
- Priority levels
- Countdowns, categories and other furniture
- Any pitch or promotional wording, on the front page or anywhere else

## Where it will live

The app is intended to run on Vercel with a MySQL database behind it. It must also be easy to run on a developer's own machine with no
database server to set up, so that trying a change is quick.

It should be built so that its parts can be changed and rearranged without
disturbing each other. Much of the design above is expected to be refined
by trying things, and the app should make trying things cheap.

## Tensions

These pull against each other. None has a final answer; each needs holding
in balance.

**A free document, a constrained one.** The author should feel they are
simply writing. The result must still be structured enough to pick gifts
from and to search, and consistent enough to look good every time.

**Gifts and notes.** Two kinds of entry in one flow, written the same way,
meaning different things. Too much ceremony in choosing and writing stops
feeling like writing; too little and people cannot tell what is a gift.

**Easy to edit, and relied upon.** A list can be rewritten with a
keystroke, but saying you are getting something is a commitment about a
particular thing. Changing or removing a gift that someone is getting must
not quietly strand them: they are told, and a removed gift can come back
with their plans intact.

**Left to the givers, and still dependable.** Nothing stops two people
getting the same thing; the app only makes sure each can see the other and
gives them somewhere to talk. That trusts people to look and to speak up.

**A conversation, on a quiet page.** A chat beneath every gift is exactly
the kind of thing that turns a list into an application. It earns its place
only by staying folded away and plain.

**Open addresses, kept surprises.** Lists are readable by anyone with the
address, and yet who is giving what must stay among the givers and away
from the recipient. A visitor cannot see who is getting what, so a visitor
can also buy something that is already being got.

**Quiet, and discoverable.** Controls that appear only when pointed at keep
the page calm. On a phone there is nothing to point with, and a relative
who opens the app twice a year still has to find the way to say what they
are getting.

**Simple now, flexible later.** The first version shows nothing about
groups or sharing, while being shaped for a future in which authors choose
exactly who sees each list.

**Useful extras, and calm.** Filtering, search and questions are all
wanted. Each is also the kind of thing that made the earlier attempts feel
like business software. They earn their place only if they can be added
without the list ceasing to look like a document.

**Festive, and year-round.** It begins as a Christmas list and should feel
like one. The same app holds birthday lists, and should not look out of
place in June.

At Christmas a list is decorated, lightly: a sprig of holly in the line
under its title, a small star to close it, and a few stars around your name
at the moment you say you are getting something. The decorations are drawn,
never emoji; they sit at the edges of a list and never among its gifts; and
no wording changes with them. They go up on the first of December and come
down on the 28th, on every list, so that for the rest of the year nothing
is left hanging.

**Rich links, on other people's terms.** Link cards and pictures drawn from
shops' pages make a list more useful and better looking, but depend on what
those pages offer. A gift has to look right when a link yields nothing but
its address. Some pages turn away anything that is not a person at a
browser, and some are only briefly out of sorts; a page that yields nothing
is tried again a few times over the following week, and after that its
address stands for it. A picture is taken from what a page offers for the
purpose. Amazon offers none, so its picture is found in the page itself,
which holds only for as long as Amazon builds its pages the same way.

**Minimal accounts, real recovery.** Asking for as little as possible keeps
joining light. A password with no way back in is a dead end, which is why
email exists here at all.
