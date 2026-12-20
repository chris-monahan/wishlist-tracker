import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Kysely, MysqlDialect, SqliteDialect, type MysqlPool, type SqliteDatabase } from "kysely";
import type { PoolOptions } from "mysql2";
import { migrate } from "./migrate";
import type { Database, Db, Dialect } from "./types";

// One database, two possible homes. Told where a MySQL server is, the app
// uses that; otherwise a SQLite file on disk, which needs no setup.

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

/**
 * Where the MySQL server is, if the settings name one. It can be given as a
 * single address in DATABASE_URL, or as its parts: MYSQL_HOST, MYSQL_PORT,
 * MYSQL_DATABASE, MYSQL_USER and MYSQL_PASSWORD. The parts are the safer way
 * to give a password, which inside an address must have some of its
 * characters written in code.
 */
export function mysqlServer(): PoolOptions | null {
  const url = process.env.DATABASE_URL?.trim();
  const host = process.env.MYSQL_HOST?.trim();
  let server: PoolOptions;
  if (url) {
    if (!/^mysql:\/\//i.test(url)) throw new Error("DATABASE_URL must be a mysql:// address. Leave it unset to use a local SQLite file.");
    server = { uri: url };
  } else if (host) {
    const { MYSQL_DATABASE: database, MYSQL_USER: user, MYSQL_PASSWORD: password } = process.env;
    if (!database || !user || !password) throw new Error("MYSQL_HOST is set, so MYSQL_DATABASE, MYSQL_USER and MYSQL_PASSWORD must be set as well.");
    server = { host, port: Number(process.env.MYSQL_PORT) || 3306, database, user, password };
  } else return null;
  return { ...server, ...(process.env.MYSQL_SSL === "true" ? { ssl: { rejectUnauthorized: true } } : {}) };
}

/** How long a connection may sit unused before it is tried out before being used again. */
const TRUST_FOR = 10_000;

/** The little of a pooled connection that checking it needs. */
interface Checkable {
  ping(done: (err: unknown) => void): void;
  destroy(): void;
}

/**
 * A pool that tries a connection before handing it over, if it has sat
 * unused for a while.
 *
 * A database server drops connections that go quiet, some after only a few
 * seconds. A program that is running hears of it and the pool opens another.
 * But a serverless host freezes the program between requests, so it hears
 * nothing, and on waking would send its first query down a line that is no
 * longer there. That request would fail. A quick word with the server first
 * finds a dead line and replaces it, and costs one short trip only after a
 * pause.
 */
export function checkingPool<C extends Checkable>(pool: { getConnection(done: (err: unknown, conn: C) => void): void; end(done: (err: unknown) => void): void }): MysqlPool {
  const lastUsed = new WeakMap<C, number>();
  const hand = (done: (err: unknown, conn: C) => void, triesLeft: number) =>
    pool.getConnection((err, conn) => {
      if (err) return done(err, conn);
      const used = lastUsed.get(conn);
      const over = () => {
        lastUsed.set(conn, Date.now());
        done(null, conn);
      };
      // New, or used a moment ago.
      if (used == null || Date.now() - used < TRUST_FOR) return over();
      conn.ping((dead) => {
        if (!dead) return over();
        conn.destroy();
        if (triesLeft > 0) hand(done, triesLeft - 1);
        else done(dead, conn);
      });
    });
  return {
    // What is handed over is the pool's own connection, which is more than this needs to know about it.
    getConnection: (done) => hand(done as unknown as (err: unknown, conn: C) => void, 5),
    end: (done) => pool.end(done),
  };
}

async function open(): Promise<Handle> {
  const server = mysqlServer();
  let handle: Handle;
  if (server) {
    const { createPool } = await import("mysql2");
    const pool = createPool({ ...server, connectionLimit: Number(process.env.MYSQL_POOL_SIZE) || 5 });
    handle = { db: new Kysely<Database>({ dialect: new MysqlDialect({ pool: checkingPool(pool) }) }), dialect: "mysql" };
  } else {
    if (process.env.VERCEL) throw new Error("No database has been named. A hosted deployment needs a MySQL database: set DATABASE_URL, or MYSQL_HOST and the settings that go with it.");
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
