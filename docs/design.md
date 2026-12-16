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
which someone else can claim.

A gift has one required part and several optional ones:

- **A main line** saying what it is. This is the only thing a gift must
  have.
- **A description** in free text: sizes, colours, why they want it, where to
  find it.
- **One picture.**
- **Links.** Any link written in the description also appears beneath the
  gift as a small card.

A gift must look right with any combination of these: a bare line; a line
and a paragraph; a line and a picture; all of them with three links
underneath. No combination should look like a form with fields left empty.

Not everything on a list is a gift. People also want to write things that
nobody can claim: "I'm a medium in everything", "Please, nothing that needs
dusting", "For the kitchen:". These are **notes**, and they sit in the same
flow as the gifts.

### Writing and editing

The author edits a list in place. There is no separate editing mode.

Supporting controls float beside whatever is being edited, in the way
modern block-based document editors work: choosing whether an entry is a
gift or a note, adding a picture, moving an entry, removing it.

The freedom is deliberate, and so are its limits. The author can write
freely and arrange entries freely, but cannot style text or build layouts.
Every list therefore looks like it belongs with every other.

Telling a gift from a note, at the moment of writing, is the hardest
interaction in the design. It should cost the author almost nothing to
choose, and nothing at all to change their mind afterwards. It is the part
most likely to be reworked, and it should stay easy to rework.

### Three ways of seeing a list

The same list looks slightly different depending on who is looking.

- **A visitor**, not signed in, sees the list as written and an invitation
  to sign in to make their own list and to claim things. They see nothing
  about claims.
- **A giver**, signed in and looking at someone else's list, sees which
  gifts are claimed and by whom, and can claim any that are not.
- **The recipient**, looking at their own list, sees what they wrote and can
  change it. They see nothing about claims.

## Claiming

Claiming a gift tells the other givers "I've got this one".

**A claim shows who made it.** The name is the point. Knowing only that
something is taken tells you to choose something else. Knowing who took it
lets you go halves with them, buy the thing that goes with it, or ask them
about it a week before Christmas. A named claim is also a small promise
made in front of the family, which makes it less likely to be made lightly.

**A claim is always visible to givers,** not revealed on pointing, because
people scan a list to see what is still available. The control to make a
claim is the opposite: it matters only for the gift you are looking at, so
it appears only there.

**Your own claims are marked as yours,** and that mark is where you release
one.

**The recipient never learns anything about claims.** Not who, not what,
not how many. Nothing they can see or do on their own list should let them
work it out.

### Surprise ideas

A giver can add a gift to someone else's list. The recipient never sees it;
the other givers do, and can claim it like any other gift. It is for the
thing you know they would love and would never ask for. Like everything
else here it is understated: an ordinary gift, quietly marked as someone's
suggestion.

### Lists kept for someone else

A person can keep a list on behalf of someone who will not use the app
themselves, such as a small child. On such a list the author is not the one
being surprised, and can see claims like any other giver.

This changes who knows what, so it is made plain to both sides. The author
is told, when choosing, what each kind of list will and will not show them.
And anyone claiming from such a list can see that its author is able to see
claims.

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
joined can see everyone's lists and claims. Nothing about sharing is shown,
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
- Claiming, with names
- Surprise ideas
- Lists kept for someone else
- Several lists per person
- A place for members to browse every list
- A quiet filter on a list: everything, what is still available, what I
  have claimed

**Wanted, after the heart of it works**

- Search across lists, for standing in a bookshop wondering who wanted
  books
- Asking a list's author a question about a gift without revealing who is
  asking

**Deliberately left out**

- Groups or circles as something people see and manage
- Budgets, prices as a required field, and spending totals
- "Bought" and "wrapped" statuses, and a shopping tracker
- Priority levels
- Countdowns, categories and other furniture
- Any landing page, pitch, or promotional wording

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
simply writing. The result must still be structured enough to claim from,
filter and search, and consistent enough to look good every time.

**Gifts and notes.** Two kinds of entry in one flow, written the same way,
meaning different things. Too much ceremony in choosing and writing stops
feeling like writing; too little and people cannot tell what can be
claimed.

**Easy to edit, and relied upon.** A list can be rewritten with a
keystroke, but a claim is a commitment someone has made about a particular
thing. Changing or removing a gift that someone has claimed must not
quietly strand them.

**Open addresses, kept surprises.** Lists are readable by anyone with the
address, and yet who is giving what must stay among the givers and away
from the recipient. A visitor cannot see claims, so a visitor can also buy
something already claimed.

**Quiet, and discoverable.** Controls that appear only when pointed at keep
the page calm. On a phone there is nothing to point with, and a relative
who opens the app twice a year still has to find the way to claim.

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

**Rich links, on other people's terms.** Link cards and pictures drawn from
shops' pages make a list more useful and better looking, but depend on what
those pages offer. A gift has to look right when a link yields nothing but
its address.

**Minimal accounts, real recovery.** Asking for as little as possible keeps
joining light. A password with no way back in is a dead end, which is why
email exists here at all.
