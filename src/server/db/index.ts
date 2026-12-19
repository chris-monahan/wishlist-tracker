import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Kysely, MysqlDialect, SqliteDialect, type SqliteDatabase } from "kysely";
import { migrate } from "./migrate";
import type { Database, Db, Dialect } from "./types";

// One database, two possible homes. With DATABASE_URL set to a mysql:// address
// the app uses MySQL; without it, a SQLite file on disk, which needs no setup.

export type Handle = { db: Db; dialect: Dialect };

/** Node's built-in SQLite, wrapped in the small shape Kysely's SQLite dialect expects. */
function builtinSqlite(path: string): SqliteDatabase {
  const mod = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite") | undefined;
  if (!mod) throw new Error("This version of Node has no built-in SQLite. Use Node 22.13 or later, or set DATABASE_URL to a MySQL address.");
  const db = new mod.DatabaseSync(path);
  db.exec("pragma foreign_keys = on");
  if (path !== ":memory:") db.exec("pragma journal_mode = wal");
  db.exec("pragma busy_timeout = 5000");
  type Param = null | number | bigint | string | Uint8Array;
  const clean = (params: ReadonlyArray<unknown>): Param[] =>
    params.map((p) => (typeof p === "boolean" ? (p ? 1 : 0) : p === undefined ? null : (p as Param)));
  return {
    close: () => db.close(),
    prepare(sql: string) {
      const st = db.prepare(sql);
      return {
        reader: st.columns().length > 0,
        // Rows arrive as bare objects with no prototype, which can't be handed to a page; copy them into ordinary ones.
        all: (params) => st.all(...clean(params)).map((row) => ({ ...row })),
        run: (params) => st.run(...clean(params)),
        iterate: (params) => st.iterate(...clean(params)) as IterableIterator<unknown>,
      };
    },
  };
}

async function open(): Promise<Handle> {
  const url = process.env.DATABASE_URL?.trim();
  let handle: Handle;
  if (url && /^mysql:\/\//i.test(url)) {
    const { createPool } = await import("mysql2");
    const pool = createPool({
      uri: url,
      connectionLimit: Number(process.env.MYSQL_POOL_SIZE) || 5,
      ...(process.env.MYSQL_SSL === "true" ? { ssl: { rejectUnauthorized: true } } : {}),
    });
    handle = { db: new Kysely<Database>({ dialect: new MysqlDialect({ pool }) }), dialect: "mysql" };
  } else if (url) {
    throw new Error("DATABASE_URL must be a mysql:// address. Leave it unset to use a local SQLite file.");
  } else {
    if (process.env.VERCEL) throw new Error("DATABASE_URL is not set. A hosted deployment needs a MySQL database.");
    // The comments tell the build not to bundle the project's files on account of these paths.
    const path = resolve(/*turbopackIgnore: true*/ process.env.SQLITE_PATH?.trim() || ".data/wishlist.db");
    mkdirSync(/*turbopackIgnore: true*/ dirname(path), { recursive: true });
    handle = openSqlite(path);
  }
  await migrate(handle.db, handle.dialect);
  return handle;
}

function openSqlite(path: string): Handle {
  return { db: new Kysely<Database>({ dialect: new SqliteDialect({ database: builtinSqlite(path) }) }), dialect: "sqlite" };
}

/** A fresh, empty database held in memory. Used by the tests. */
export async function openMemory(): Promise<Handle> {
  const handle = openSqlite(":memory:");
  await migrate(handle.db, handle.dialect);
  return handle;
}

// Kept on globalThis so a development server's hot reloads share one connection.
const store = globalThis as unknown as { __wishlistDb?: Promise<Handle> };

export function getHandle(): Promise<Handle> {
  if (!store.__wishlistDb) {
    store.__wishlistDb = open().catch((e) => {
      store.__wishlistDb = undefined;
      throw e;
    });
  }
  return store.__wishlistDb;
}

export async function getDb(): Promise<Db> {
  return (await getHandle()).db;
}

/** True when an insert failed because the row would break a unique or primary key. */
export function isUniqueViolation(e: unknown): boolean {
  const x = e as { code?: string; errno?: number; errcode?: number; message?: string } | null;
  if (!x) return false;
  return x.code === "ER_DUP_ENTRY" || x.errno === 1062 || x.errcode === 1555 || x.errcode === 2067 || /UNIQUE constraint failed/i.test(x.message ?? "");
}
