# Previous examples in depth

Three of the eight earlier attempts described in
[previous-examples.md](previous-examples.md) were among the strongest and
were examined closely: their source was read in full and each was run and
used with two test people.

- **Claude Fable**, which calls itself "Christmas gift lists"
- **Gemini Carbon, second attempt**, "North Pole Lists"
- **Gemini Neon**, "MerryList"

Each section below ends with the owner's own assessment.

## Side by side

| | Claude Fable | Gemini Carbon (second) | Gemini Neon |
| --- | --- | --- | --- |
| How you get in | One shared passcode, then pick your name | Tap your profile; optional four-digit PIN | Username and password; join a group by invite link |
| Can a list's owner see their own claims? | Yes, by picking someone else's name | Yes, by tapping a profile with no PIN, or by creating a new one | Only by registering a second account |
| Two people claim the same item at once | The second is told who got there first | The second gets an error, but the item still offers to be claimed | The same as Gemini Carbon |
| The owner deletes an item someone has claimed | It stays visible to the claimer, marked as taken off the list | The claim disappears without a word | It stays, with a note to the claimer and a way to dismiss it |
| The owner edits an item someone has claimed | The claimer is not told | The claimer is not told | The claimer is not told |
| Other people's changes | Appear within a few seconds | Appear only on navigating or reloading | Appear only on navigating or reloading |
| On a phone | The side rail becomes a strip of tabs; rows restack | The family sidebar stacks above the list | The member sidebar stacks above the list |
| Accessibility | Proper dialogs, visible keyboard focus, reduced-motion support, dark mode | Little | Little |
| Tests | For the rules about who sees what | None | None |

## Claude Fable — "Christmas gift lists"

The most restrained of the eight. It presents itself as a mail-order wish
book: pale paper, a ruled masthead, serif headings, and items set as plain
catalogue rows.

### Using it

- **Getting in.** A passcode screen ("These lists are private. Whoever set
  them up can give you the passcode."), then "Who are you?" with each
  person's name as a button and a field to add your own.
- **Layout.** A side rail lists "My shopping", "Your list" and each other
  person, with a line under each such as "2 of 5 spoken for". A countdown to
  Christmas sits above the title.
- **Your own list.** A plain statement of the privacy rule: "Claims stay
  hidden from you here, and so do the surprise ideas the others add."
- **Someone else's list.** "2 of 5 spoken for. Dana can't see who is getting
  what." An "I'll get this" button on each unclaimed item, and "Add a
  surprise idea".
- **Adding and editing.** A pop-up dialog with four fields: what it is,
  price, link, notes.
- **My shopping.** Everything you have claimed, grouped by who it is for,
  with "still to buy" and "bought" totals.
- **Someone without a device.** "Add someone" creates a list for a person
  who will not open the site, such as a child. Everything on it counts as a
  surprise idea.

### One item

A row, not a card: a bold title, a dotted line leading to the price, the
note beneath, and the link shown as the shop's web address. On the right
sits either the claim button or a tilted rubber stamp: "YOURS TO GET",
"SPOKEN FOR" with "by Dana" underneath, or "BOUGHT". The stamp lands with a
small animation. Edit and Remove appear only for whoever added the item.

### Rules and safeguards

- **Who sees what.** One function on the server decides what each person may
  see. On your own list you receive only the items you added yourself, with
  the claim stripped off. Anything you are not allowed to see answers
  exactly like something that does not exist, so nobody can probe for hidden
  surprises.
- **Claim conflicts.** A claim succeeds only if the item is still unclaimed
  at that instant. The loser is told "Dana got there first."
- **Deleting a claimed item.** It is kept as a marked copy for the claimer,
  and the owner gets the same response either way, so deleting your own wish
  tells you nothing about claims.
- **Keeping up to date.** The page checks for changes every few seconds
  while it is visible.

### How it stores things

Two tables: people, and gifts. The claim lives on the gift itself, along
with a "bought" flag and a "removed" flag. There is no concept of a group:
one installation serves one set of people.

### Weaknesses

- **Identity is on trust.** Anyone with the passcode can pick any name,
  including someone else's, and so see their own claims.
- **Anyone can remove anyone** except themselves.
- **Removing a person deletes the gifts others had claimed for them**, with
  no marked copy left behind, which contradicts how single items are
  handled.
- **Bad input is dropped silently.** A price typed as "about ten" or a
  malformed link is discarded without telling the person.
- **Editing a claimed item** leaves the claim in place and tells nobody.
- **Sharing a device.** The remembered tab is not reset when someone
  switches person.

### Worth keeping

1. The single server-side decision about what each person may see, with
   "not found" for anything hidden.
2. The claim that can only succeed once, with a friendly message for the
   loser.
3. Checking for changes every few seconds.
4. The marked copy that protects a claimer from a silent deletion.
5. Copy that says in plain words what is private.

### What adds weight

Surprise ideas and the authorship rules they bring; the flow for people
without devices; the shopping page with totals and price handling; two
storage back-ends; the side rail, countdown and custom fonts.

### The owner's assessment

The preferred aesthetic of all eight, and the one most in keeping with the
intended feel, though it needs developing further. Its understatedness is a
virtue. The surprise idea feature is liked.

## Gemini Carbon, second attempt — "North Pole Lists"

A family-tablet idea: tap your face to get in. It has the friendliest entry
and the heaviest feature set of the three.

### Using it

- **Getting in.** "Who's checking the list?" over a grid of profile cards,
  each with an emoji avatar, a line of sizes and hints, a count of wishes,
  and a "PIN" or "1-Tap" chip. A profile with a PIN opens an on-screen
  keypad.
- **Layout.** A sidebar with "My Wishlist", "My Claimed Gifts" and a "Shop
  For Family" list of members, each showing how many items are still open.
- **Your own list.** A notice headed "Spoiler-Free Shield Active".
- **Someone else's list.** Filter chips ("All", "Available", "Claimed by
  Me"), a "Claim Gift" button on each item, and a violet "Add Secret Idea"
  button.
- **Adding and editing.** Pop-up dialogs: title, one of three priorities,
  price, link, notes.
- **After claiming.** Three status buttons (Claimed, Purchased, Wrapped), an
  optional note for other buyers such as "Splitting with Dad", and Unclaim.
- **My Claimed Gifts.** Tiles for bought, wrapped and estimated total, with
  gifts grouped by recipient.

### One item

A rounded white card: badges for priority and price, a violet badge on
secret ideas naming who added them, the title, the description, a "Store
Link" button, and a footer for the claim. Someone else's claim shows as
"Claimed by" with their avatar and name, a status, and their note. On your
own list the footer is absent.

### Rules and safeguards

- **Who sees what.** One function on the server removes secret ideas and
  strips claims for the person a list is for. Counts shown to that person
  exclude anything that would give a claim away.
- **Claim conflicts.** The database allows only one claim per item; the
  second attempt is refused with a message.
- **Notes between buyers** are visible to everyone except the recipient.

### How it stores things

Three tables: members, gift items, and claims. A claim is its own record
with a status and a note, and the database permits one per item. A secret
idea is an ordinary item with a flag. There is no group: one installation is
one household.

### Weaknesses

- **Identity is the loosest of the three.** Anyone can tap a profile with no
  PIN, or create a new profile, and see every claim on their own list.
  Someone can also set a PIN on another person's PIN-less profile and lock
  them out. Profiles cannot be deleted.
- **A default signing secret is built in.** If the real one is never set,
  anyone can forge a login.
- **Every action reloads the whole page.** After claiming, the chosen filter
  resets and the page jumps back to the top.
- **Deleting a claimed item** silently removes the claim.
- **After losing a claim conflict** the item still offers to be claimed.
- **On a narrow screen** the family sidebar sits above the list, so the
  gifts start partway down the page.
- **Link checking is cosmetic**: any text is accepted as a link.

### Worth keeping

1. The single server-side function that hides claims.
2. One claim per item enforced by the database.
3. The owner's view simply has no claim area.
4. A note between buyers as a cheap way to coordinate.
5. A filter on a list.

### What adds weight

Secret ideas as a second kind of item with separate permissions; the PIN
system and its keypad; the three-step status and its statistics; emoji,
colour and bio customisation; one very large interface component with pop-up
dialogs throughout.

### The owner's assessment

On reflection, among the weakest of the three. The filter is a good thing.
The secret idea feature is liked. The Christmas emoji as people's icons are
not. The profile concept seems broken and too reliant on people setting
PINs. The grid showing everyone at once is appealing, but as a way to browse
everyone's lists, not as a way to choose who you are.

## Gemini Neon — "MerryList"

The only one of the three with real accounts, and the most conventional web
application: separate pages, a navigation bar, groups you create and join.

### Using it

- **Getting in.** A landing page with a pitch and four feature cards beside
  a form to create an account or sign in.
- **Groups.** A dashboard of the groups you belong to. Creating one produces
  an invite code such as "HOLLY-7K2M" and a link.
- **Joining.** The invite link opens a page naming the group. If you are not
  signed in, the form carries the invitation through account creation.
- **A group page.** A member list, then the selected person's wishlist with
  a search box and filters. Your own is headed "Spoiler-Free Shield Active";
  someone else's, "Secret Shopper Mode".
- **Adding and editing.** A pop-up dialog: name, price, size or variant,
  link, one of four priorities, notes.
- **After claiming.** "Mark Purchased", "Add Note" and "Unclaim".
- **Questions.** A buyer can ask the list's owner a question about an item
  under an alias such as "Secret Elf #1". The owner sees the question
  without knowing who asked, and can reply.
- **My Claimed Gifts.** Four counters and the claimed gifts grouped by
  recipient.

### One item

A stacked card: a priority badge, a size or variant chip, the title, a price
on the right, the description, a link shown as "View at" the shop's name,
and a toggle for questions. Someone else's claim shows their initials, their
name, whether they have bought it, and their note. Claiming updates the card
in place.

### Rules and safeguards

- **Who sees what.** When you view your own list the server does not look up
  claims at all, so there is nothing to leak. Attempts to claim or unclaim
  your own items are refused before the server checks whether a claim
  exists.
- **Claim conflicts.** The database allows only one claim per item; the
  second attempt is refused with a message.
- **Removing an item** always archives it and never deletes it, so the owner
  learns nothing from the act. A claimer sees "Heads up: … removed this item
  from their wishlist" with a Dismiss button.
- **Question askers** are stored but never sent to anyone; only "is this my
  own question" is returned.

### How it stores things

Seven tables: users, sessions, groups, group membership, gift items, claims,
and questions. An item belongs to one group, so a person keeps a separate
list in each group they are in. The same structure is written out separately
for SQLite and for MySQL, and a small adapter chooses between them, which
gives a zero-setup local database and a hosted one in production.

### Weaknesses

- **Other people's changes do not appear** until you navigate or reload.
- **Very little accessibility work**: dialogs that do not trap focus,
  unlabelled controls, errors that are not announced.
- **No limit on sign-in attempts**, and no way to reset a password.
- **Groups are permanent.** There is no way to leave or delete one, or to
  remove a member.
- **The database structure is kept in three copies** that have to agree.
- **The search box promises more than it searches.**
- **After losing a claim conflict** the item still offers to be claimed.
- **Seen once in use, cause not established:** creating an account through
  an invite link succeeded but left the form on screen, so a second attempt
  reported the username as taken.

### Worth keeping

1. Not looking up claims at all for the owner's own view.
2. Refusing the owner's probes before checking anything.
3. One claim per item enforced by the database.
4. Archiving on removal, with a note the claimer can dismiss.
5. The invitation that survives account creation.

### What adds weight

Groups, invite codes, rotation and roles; a separate list per group;
questions with aliases; two databases kept in step by hand; search, filters,
four priorities and a strip of counters.

### The owner's assessment

Liked: people shown by their initials; search, very much; the anonymous
questions, as a neat feature; a local SQLite database that can be exchanged
for MySQL. Shareable links and codes are appealing, though lists should have
public addresses of their own in place of invitations. The group concept is
too much.

## The owner's assessment of the group

- **Both Gemini attempts are too busy.** They feel like festive data-entry
  applications, carry corporate-looking promotional interface, and let
  technical jargon into what people read. The GPT attempts share the fault.
  This is a useful tool for a close-knit group of people, not a product
  demonstration.
- **Both Gemini attempts were built on a framework version that was close to
  the end of its support** when they were reviewed.
- **In all of them, adding and editing items is the weakest part.** It
  should feel like editing a document, not filling in a form.
