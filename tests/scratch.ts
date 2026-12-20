import { existsSync } from "node:fs";
import { Kysely, MysqlDialect, sql } from "kysely";
import { createPool, type PoolOptions } from "mysql2";
import { mysqlServer } from "@/server/db";
import { migrate } from "@/server/db/migrate";
import type { Database, Db } from "@/server/db/types";

// The same tests, against a real MySQL server in place of the database held
// in memory. `npm run test:mysql` uses this; `npm test` never does.
//
// A database used this way is emptied over and over, so it must be one set
// aside for the purpose. The run marks it as such before it starts (see
// scratch-setup.ts), and nothing here will empty a database without the mark.

/** A table whose only job is to say: this database belongs to a test run. */
export const MARK = "__wishlist_test_run";

/** Where the server is, read from a file kept out of git. */
export function scratchServer(): PoolOptions {
  const file = process.env.TEST_DATABASE_FILE ?? ".env.mysql.local";
  if (existsSync(file)) process.loadEnvFile(file);
  const server = mysqlServer();
  if (!server) throw new Error(`To run the tests against MySQL, name the server in ${file}, as the app itself is told (see .env.example).`);
  return server;
}

let shared: Db | null = null;
let made: string[] | null = null;

const tablesIn = async (db: Db): Promise<string[]> => (await sql<Record<string, string>>`show tables`.execute(db)).rows.map((row) => Object.values(row)[0]);

/** The marked database with the app's tables in it and nothing in them, as each test expects to start. */
export async function emptyScratch(): Promise<{ db: Db }> {
  shared ??= new Kysely<Database>({ dialect: new MysqlDialect({ pool: createPool({ ...scratchServer(), connectionLimit: 3 }) }) });
  const db = shared;
  const there = await tablesIn(db);
  if (!there.includes(MARK)) throw new Error("This database has not been marked for tests, so it will not be emptied. Run the tests with `npm run test:mysql`.");
  const tables = there.filter((t) => t !== MARK).sort();

  // One connection for all of it, because the switch below is per connection.
  await db.connection().execute(async (conn) => {
    await sql`set foreign_key_checks = 0`.execute(conn);
    // The quick way when the tables are as the app made them; otherwise, start over.
    const asMade = made != null && made.join() === tables.join();
    for (const table of tables) {
      if (asMade && table === "meta") continue;
      await (asMade ? sql`truncate table ${sql.table(table)}` : sql`drop table ${sql.table(table)}`).execute(conn);
    }
    await sql`set foreign_key_checks = 1`.execute(conn);
  });
  if (made == null || made.join() !== tables.join()) {
    await migrate(db, "mysql");
    made = (await tablesIn(db)).filter((t) => t !== MARK).sort();
  }
  return { db };
}
