# Wish lists

A small site where a family or a group of friends keep their wish lists and
quietly sort out between themselves who is getting what.

Each person writes a list the way they would write a page of a document.
Everyone else can read it, say what they are getting from it, talk that over
between themselves, and add ideas of their own. The person a list is for
never sees any of that.

The thinking behind it is in [docs/design.md](docs/design.md).

## Running it on your own machine

You need Node 22.13 or later. Nothing else: without any settings the app keeps
its data in a file under `.data/`.

```
npm install
npm run dev
```

Then open http://localhost:3100. The first visit asks you to make the first
account. That account gets the link everyone else uses to join, under
"Your details".

To start with some made-up people and lists instead:

```
npm run seed
```

This only works on an empty local database. The sample people and their
shared password are listed at the top of [scripts/seed.ts](scripts/seed.ts).
To start again from nothing, stop the app and delete the `.data` folder.

Other commands:

| Command             | What it does                                         |
| ------------------- | ---------------------------------------------------- |
| `npm test`          | Runs the tests of the rules (who can see and do what) |
| `npm run typecheck` | Checks the types                                     |
| `npm run build`     | Builds the site as it would be deployed              |

The page at `/specimen` shows every combination of the parts an entry can
have, in every way a list can be seen. Nothing on it is saved. It is the
quickest way to check a design change against all the cases at once. It is
only there while running `npm run dev`; a deployed site has no such page.

## Settings

All settings are environment variables, described in
[.env.example](.env.example). For local use put them in `.env.local`.

- **Database.** Told where a MySQL or MariaDB server is, the app uses it:
  either by `MYSQL_HOST`, `MYSQL_DATABASE`, `MYSQL_USER` and `MYSQL_PASSWORD`,
  or by a single `DATABASE_URL`. Without either it uses a local SQLite file.
  The tables are created on first use in every case.
- **Email.** The only email the app sends is the link for a forgotten
  password. Set the `SMTP_*` values to send it. Without them the email is
  printed to the server's log instead, which is enough for local use.
- **Address.** `SITE_URL` is the address used in emailed links.
- **Version.** The foot of the home page and of "Your details" says which
  version this is, as `wishlist-tracker 0.2.0 · 99b31a6`. The name and
  number are read from [package.json](package.json) and the commit from the
  build, so the only thing to keep up by hand is the number in
  package.json. Set `SOURCE_URL` to make the line a link to where the code
  is kept. On Vercel the commit comes from `VERCEL_GIT_COMMIT_SHA`, which a
  project provides when "Enable access to System Environment Variables" is
  ticked; without it the build asks git instead.
- **Looking after the site.** `CRON_SECRET` lets the host's schedule run the
  daily clearing-out, and `ADMIN_SECRET` lets whoever runs the site put back
  what someone removed. Both are described under
  [Looking after it](#looking-after-it).

## Deploying

The app is a standard Next.js project and is meant for Vercel with a MySQL
database:

1. Create a MySQL or MariaDB database that can be reached from outside its
   host, and set `MYSQL_HOST`, `MYSQL_DATABASE`, `MYSQL_USER` and
   `MYSQL_PASSWORD` in the project's environment variables, with
   `MYSQL_SSL=true` if the server offers an encrypted connection.
   Vercel's own addresses change, so the database has to accept connections
   from any address.
2. Set the `SMTP_*` values and `SITE_URL`.
3. Set `CRON_SECRET` to a long random string, so the daily clearing-out can
   run. The schedule itself is in [vercel.json](vercel.json). Set
   `ADMIN_SECRET` to another, to be able to put things back for people.
4. Deploy, visit the site, and make the first account.

A deployment refuses to start without a database to go to, because a file
on a serverless host does not last.

Every page asks the database several things in a row, so the app should run
close to it. [vercel.json](vercel.json) places it in Vercel's London region
(`lhr1`). If the database is somewhere else, change `regions` there to the
region nearest to it.

Before deploying, the database can be tried from your own machine. Put the
same `MYSQL_*` settings in a file called `.env.mysql.local`, which git
ignores and the app does not read, and then:

- `npm run check:db` connects and reports what it finds: whether the
  connection can be encrypted, how long a query takes, the server's limits,
  and what tables are there. It changes nothing.
- `npm run test:mysql` runs the whole test suite against that database in
  place of the one held in memory. It refuses to start unless the database
  is empty, and empties it again when it has finished, so use it before the
  first deployment or on a database kept for the purpose.

## Looking after it

**The daily clearing-out.** An idea that someone takes off a list is kept,
out of sight, for at least 48 hours and then deleted by the next daily run,
along with what was said about it, unless someone else is still getting it.
The deleting is done by `GET /api/janitor`, which Vercel calls once a day
at about 04:00 UTC, sending `CRON_SECRET` as a bearer token. It only
ever runs on the production deployment. A run that is missed or repeated
does no harm: the next one picks up whatever is due. Nothing else is ever
deleted this way. A gift taken off a list by its author is kept until the
list itself is deleted.

**Putting back what someone removed.** Whoever holds `ADMIN_SECRET` can put
back everything of one kind that a person has removed and that is still
kept, by sending `POST /api/restore` with the secret as a bearer token:

```sh
curl -X POST https://your-site.example/api/restore \
  -H "Authorization: Bearer $ADMIN_SECRET" \
  -H "Content-Type: application/json" \
  --data '{"entity": "giftSuggestions", "user": "someone@example.com"}'
```

- `entity` is `gifts`, for gifts taken off the lists that person wrote, or
  `giftSuggestions`, for ideas they took off other people's lists.
- `user` is the person's id or their email address.

The answer lists what was put back and anything that could not be, with the
reason. Everything comes back with whoever was getting it and whatever was
said about it. A removed idea can be put back for as long as it is kept: at
least 48 hours, and longer if someone else is still getting it. The same
secret also works for running the clearing-out by hand.

## How it is put together

| Where                 | What                                                              |
| --------------------- | ----------------------------------------------------------------- |
| `src/server/`         | The rules, with no knowledge of web pages: accounts, lists, who is getting what, the secret chat |
| `src/server/access.ts`| The one place that decides what a viewer is to a list             |
| `src/server/pdf/`     | A list laid out as a PDF, with the font files it carries          |
| `src/server/upkeep.ts`| What is done to the site from outside its pages: the daily clearing-out, and putting back what someone removed |
| `src/server/db/`      | The tables, and the choice between MySQL and SQLite               |
| `src/app/`            | Pages, and the small endpoints the pages call                     |
| `src/components/list/`| The list page: the editor, an entry as read, the chat, link cards |
| `src/lib/`            | Types and text helpers shared by the server and the browser       |
| `tests/`              | Tests of the rules, run against a database held in memory         |
| `prototype/`          | The static mock-up the design started from                        |

Two things are worth knowing before changing anything:

- **Who sees what is decided on the server.** `buildView` in
  `src/server/lists.ts` leaves who is getting what, the secret chat, and
  ideas added by others, out of what is sent to anyone who must not see
  them. Nothing is hidden in the page. A PDF of a list is built by
  `paperList` instead, which reads none of those things for anyone. Who
  still sees something taken off a list is decided by `seesRemoved` in
  `src/server/access.ts`, which the list and the chat both ask.
- **"Claim" is the code's word, not the site's.** One person saying they
  are getting one gift is a row in `claims`. The pages never use the word,
  because a gift can be got by several people.
- **The two databases share one set of queries.** To keep that true, ids are
  random strings made by the app, times are counts of milliseconds, and
  yes/no values are 0 or 1.
