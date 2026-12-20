import { type Kysely, sql } from "kysely";
import type { Dialect } from "./types";

// The database structure, written once for both SQLite and MySQL. Each step
// runs at most once per database; the step reached is recorded in `meta`.

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyDb = Kysely<any>;
type Step = (db: AnyDb, dialect: Dialect) => Promise<void>;

const ID = "varchar(40)";

async function index(db: AnyDb, dialect: Dialect, name: string, table: string, columns: string[]) {
  if (dialect === "sqlite") {
    await db.schema.createIndex(name).ifNotExists().on(table).columns(columns).execute();
    return;
  }
  // MySQL has no "create index if not exists"; an index that is already there is fine.
  try {
    await db.schema.createIndex(name).on(table).columns(columns).execute();
  } catch (e) {
    if ((e as { errno?: number }).errno !== 1061) throw e;
  }
}

/** Adds a column, unless another server starting at the same moment already has. */
async function column(db: AnyDb, table: string, name: string, type: "integer", build: Parameters<ReturnType<AnyDb["schema"]["alterTable"]>["addColumn"]>[2]) {
  try {
    await db.schema.alterTable(table).addColumn(name, type, build).execute();
  } catch (e) {
    const { errno, message } = e as { errno?: number; message?: string };
    if (errno !== 1060 && !/duplicate column/i.test(message ?? "")) throw e;
  }
}

const initial: Step = async (db, dialect) => {
  const s = db.schema;

  await s.createTable("users").ifNotExists()
    .addColumn("id", ID, (c) => c.primaryKey())
    .addColumn("email", "varchar(191)", (c) => c.notNull())
    .addColumn("name", "varchar(80)", (c) => c.notNull())
    .addColumn("password_hash", "varchar(255)", (c) => c.notNull())
    .addColumn("is_admin", "integer", (c) => c.notNull())
    .addColumn("created_at", "bigint", (c) => c.notNull())
    .addUniqueConstraint("users_email_unique", ["email"])
    .execute();

  await s.createTable("sessions").ifNotExists()
    .addColumn("id", "varchar(64)", (c) => c.primaryKey())
    .addColumn("user_id", ID, (c) => c.notNull().references("users.id").onDelete("cascade"))
    .addColumn("expires_at", "bigint", (c) => c.notNull())
    .addColumn("created_at", "bigint", (c) => c.notNull())
    .execute();

  await s.createTable("password_resets").ifNotExists()
    .addColumn("id", "varchar(64)", (c) => c.primaryKey())
    .addColumn("user_id", ID, (c) => c.notNull().references("users.id").onDelete("cascade"))
    .addColumn("expires_at", "bigint", (c) => c.notNull())
    .execute();

  await s.createTable("attempts").ifNotExists()
    .addColumn("id", ID, (c) => c.primaryKey())
    .addColumn("bucket", "varchar(191)", (c) => c.notNull())
    .addColumn("at", "bigint", (c) => c.notNull())
    .execute();
  await index(db, dialect, "attempts_bucket_idx", "attempts", ["bucket", "at"]);

  await s.createTable("groups").ifNotExists()
    .addColumn("id", ID, (c) => c.primaryKey())
    .addColumn("name", "varchar(80)", (c) => c.notNull())
    .addColumn("is_everyone", "integer", (c) => c.notNull())
    .addColumn("created_at", "bigint", (c) => c.notNull())
    .execute();

  await s.createTable("group_members").ifNotExists()
    .addColumn("group_id", ID, (c) => c.notNull().references("groups.id").onDelete("cascade"))
    .addColumn("user_id", ID, (c) => c.notNull().references("users.id").onDelete("cascade"))
    .addColumn("joined_at", "bigint", (c) => c.notNull())
    .addPrimaryKeyConstraint("group_members_pk", ["group_id", "user_id"])
    .execute();
  await index(db, dialect, "group_members_user_idx", "group_members", ["user_id"]);

  await s.createTable("invites").ifNotExists()
    .addColumn("token", "varchar(64)", (c) => c.primaryKey())
    .addColumn("group_id", ID, (c) => c.notNull().references("groups.id").onDelete("cascade"))
    .addColumn("created_by", ID, (c) => c.notNull())
    .addColumn("created_at", "bigint", (c) => c.notNull())
    .addColumn("revoked_at", "bigint")
    .execute();

  await s.createTable("lists").ifNotExists()
    .addColumn("id", ID, (c) => c.primaryKey())
    .addColumn("slug", "varchar(120)", (c) => c.notNull())
    .addColumn("title", "varchar(200)", (c) => c.notNull())
    .addColumn("author_id", ID, (c) => c.notNull().references("users.id").onDelete("cascade"))
    .addColumn("for_self", "integer", (c) => c.notNull())
    .addColumn("link_access", "integer", (c) => c.notNull())
    .addColumn("created_at", "bigint", (c) => c.notNull())
    .addColumn("updated_at", "bigint", (c) => c.notNull())
    .addUniqueConstraint("lists_slug_unique", ["slug"])
    .execute();
  await index(db, dialect, "lists_author_idx", "lists", ["author_id"]);

  await s.createTable("list_access").ifNotExists()
    .addColumn("list_id", ID, (c) => c.notNull().references("lists.id").onDelete("cascade"))
    .addColumn("grantee_type", "varchar(10)", (c) => c.notNull())
    .addColumn("grantee_id", ID, (c) => c.notNull())
    .addPrimaryKeyConstraint("list_access_pk", ["list_id", "grantee_type", "grantee_id"])
    .execute();
  await index(db, dialect, "list_access_grantee_idx", "list_access", ["grantee_type", "grantee_id"]);

  await s.createTable("entries").ifNotExists()
    .addColumn("id", ID, (c) => c.primaryKey())
    .addColumn("list_id", ID, (c) => c.notNull().references("lists.id").onDelete("cascade"))
    .addColumn("kind", "varchar(10)", (c) => c.notNull())
    .addColumn("position", "integer", (c) => c.notNull())
    .addColumn("title", "varchar(300)", (c) => c.notNull())
    .addColumn("body", "text", (c) => c.notNull())
    .addColumn("image", "varchar(600)")
    .addColumn("added_by", ID, (c) => c.notNull())
    .addColumn("suggestion", "integer", (c) => c.notNull())
    .addColumn("removed_at", "bigint")
    .addColumn("content_at", "bigint", (c) => c.notNull())
    .addColumn("created_at", "bigint", (c) => c.notNull())
    .execute();
  await index(db, dialect, "entries_list_idx", "entries", ["list_id", "position"]);

  await s.createTable("claims").ifNotExists()
    // One row for each person getting an entry. Any number of people may be getting the same one.
    .addColumn("entry_id", ID, (c) => c.notNull().references("entries.id").onDelete("cascade"))
    .addColumn("user_id", ID, (c) => c.notNull().references("users.id").onDelete("cascade"))
    .addColumn("created_at", "bigint", (c) => c.notNull())
    .addColumn("seen_content_at", "bigint", (c) => c.notNull())
    .addPrimaryKeyConstraint("claims_pk", ["entry_id", "user_id"])
    .execute();
  await index(db, dialect, "claims_user_idx", "claims", ["user_id"]);

  await s.createTable("messages").ifNotExists()
    .addColumn("id", ID, (c) => c.primaryKey())
    .addColumn("entry_id", ID, (c) => c.notNull().references("entries.id").onDelete("cascade"))
    .addColumn("user_id", ID, (c) => c.notNull().references("users.id").onDelete("cascade"))
    .addColumn("kind", "varchar(20)", (c) => c.notNull())
    .addColumn("body", "text", (c) => c.notNull())
    .addColumn("created_at", "bigint", (c) => c.notNull())
    .execute();
  await index(db, dialect, "messages_entry_idx", "messages", ["entry_id", "created_at"]);

  await s.createTable("list_visits").ifNotExists()
    .addColumn("list_id", ID, (c) => c.notNull().references("lists.id").onDelete("cascade"))
    .addColumn("user_id", ID, (c) => c.notNull().references("users.id").onDelete("cascade"))
    .addColumn("seen_at", "bigint", (c) => c.notNull())
    .addPrimaryKeyConstraint("list_visits_pk", ["list_id", "user_id"])
    .execute();

  await s.createTable("images").ifNotExists()
    .addColumn("id", ID, (c) => c.primaryKey())
    .addColumn("mime", "varchar(40)", (c) => c.notNull())
    // MySQL's plain blob stops at 64 KB.
    .addColumn("bytes", dialect === "mysql" ? sql`mediumblob` : "blob", (c) => c.notNull())
    .addColumn("owner_id", ID, (c) => c.notNull())
    .addColumn("created_at", "bigint", (c) => c.notNull())
    .execute();

  await s.createTable("link_previews").ifNotExists()
    .addColumn("id", "varchar(64)", (c) => c.primaryKey())
    .addColumn("url", "text", (c) => c.notNull())
    .addColumn("title", "varchar(300)")
    .addColumn("site", "varchar(120)")
    .addColumn("image", "varchar(600)")
    .addColumn("fetched_at", "bigint", (c) => c.notNull())
    .execute();
};

/** Counts the times a linked page has given nothing, so that it can be tried again. */
const linkTries: Step = async (db) => {
  await column(db, "link_previews", "tries", "integer", (c) => c.notNull().defaultTo(0));
};

/**
 * Forgets what Amazon's pages gave before their pictures could be found, so
 * that links already on a list are looked at again and not left bare until
 * what was learned goes stale.
 */
const amazonPictures: Step = async (db) => {
  await db.deleteFrom("link_previews").where("image", "is", null).where("url", "like", "%amazon.%").execute();
};

// Only ever added to. A step that has run on a real database is never changed.
const STEPS: Step[] = [initial, linkTries, amazonPictures];

export async function migrate(db: AnyDb, dialect: Dialect): Promise<void> {
  await db.schema.createTable("meta").ifNotExists()
    .addColumn("k", "varchar(40)", (c) => c.primaryKey())
    .addColumn("v", "varchar(200)", (c) => c.notNull())
    .execute();

  const row = await db.selectFrom("meta").select("v").where("k", "=", "schema").executeTakeFirst();
  let done = row ? Number(row.v) : 0;
  while (done < STEPS.length) {
    await STEPS[done](db, dialect);
    done += 1;
    if (row || done > 1) await db.updateTable("meta").set({ v: String(done) }).where("k", "=", "schema").execute();
    else {
      // Two servers starting at once may both get here; the second insert is harmless.
      try {
        await db.insertInto("meta").values({ k: "schema", v: String(done) }).execute();
      } catch {
        await db.updateTable("meta").set({ v: String(done) }).where("k", "=", "schema").execute();
      }
    }
  }
}
