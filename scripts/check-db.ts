// Says whether the app can reach its MySQL database, and what it finds
// there. It changes nothing: no table is made, altered or read from.
//
//   npm run check:db                  reads the connection from .env.mysql.local
//   npm run check:db -- some.env      or from another file
//
// The file names the server the way the app's own settings do (see
// .env.example): MYSQL_HOST, MYSQL_PORT, MYSQL_DATABASE, MYSQL_USER and
// MYSQL_PASSWORD, or a single DATABASE_URL. The password is never printed.

import { existsSync } from "node:fs";
import { createConnection, type Connection, type ConnectionOptions } from "mysql2/promise";
import { mysqlServer } from "@/server/db";

const file = process.argv[2] ?? ".env.mysql.local";
const say = (label: string, value: unknown) => console.log(`${label.padEnd(28)} ${value}`);

function settings(): ConnectionOptions | null {
  if (existsSync(file)) process.loadEnvFile(file);
  else console.log(`(No file called ${file}; using what is already set.)`);
  if (process.env.MYSQL_HOST && !process.env.MYSQL_PASSWORD) {
    console.log(`MYSQL_PASSWORD is empty in ${file}. Type the password there, save, and run this again.`);
    process.exit(1);
  }
  // Read as the app reads them, less the choice about encryption, which is what is being found out.
  const server = mysqlServer();
  if (!server) return null;
  const { ssl: _asked, ...rest } = server;
  return rest;
}

/** The ways of connecting, most careful first. The first that works is the one to use. */
const WAYS: { name: string; setting: string; ssl?: ConnectionOptions["ssl"] }[] = [
  { name: "encrypted, certificate checked", setting: "set MYSQL_SSL=true", ssl: { rejectUnauthorized: true } },
  { name: "encrypted, certificate not checked", setting: "not something the app does; it would have to connect unencrypted", ssl: { rejectUnauthorized: false } },
  { name: "not encrypted", setting: "leave MYSQL_SSL unset" },
];

async function main() {
  const base = settings();
  if (!base) {
    console.log(`Nothing to connect with. Name the server in ${file} (see .env.example).`);
    process.exit(1);
  }

  let conn: Connection | null = null;
  for (const way of WAYS) {
    try {
      conn = await createConnection({ ...base, connectTimeout: 10_000, ...(way.ssl ? { ssl: way.ssl } : {}) });
      say("Connected", `yes (${way.name})`);
      say("For the app", way.setting);
      break;
    } catch (e) {
      const x = e as { code?: string; errno?: number; message?: string };
      say(`Tried ${way.name}`, `no: ${x.code ?? x.errno ?? "error"}`);
      // A refusal of the name or password will be the same however the line is secured.
      if (x.code === "ER_ACCESS_DENIED_ERROR" || x.code === "ER_DBACCESS_DENIED_ERROR" || x.code === "ER_HOST_NOT_PRIVILEGED") {
        console.log(
          x.code === "ER_HOST_NOT_PRIVILEGED"
            ? "The server does not accept connections from this machine. Allow its address under the host's remote access settings."
            : "The server refused the name, password or database. Check them, and that this machine's address is allowed to connect remotely.",
        );
        process.exit(1);
      }
    }
  }
  if (!conn) {
    console.log("Could not connect in any way.");
    process.exit(1);
  }

  const one = async (sql: string) => ((await conn!.query(sql))[0] as Record<string, unknown>[])[0];
  const facts = await one(
    "select version() as version, database() as db, @@character_set_database as charset, @@collation_database as collation, @@max_allowed_packet as packet, @@sql_mode as mode, @@max_user_connections as mine, @@max_connections as everyones, @@wait_timeout as idle",
  );
  // How long one small question takes to come back, which every page pays several times over.
  const started = performance.now();
  for (let i = 0; i < 5; i++) await conn.query("select 1");
  say("One query, there and back", `${Math.round((performance.now() - started) / 5)} ms from this machine`);
  say("Server", facts.version);
  say("Database", facts.db);
  say("Text is stored as", `${facts.charset} (${facts.collation})`);
  const packet = Number(facts.packet);
  // A picture can be a megabyte and a half, and travels to the database in one piece.
  say("Largest single write", `${(packet / 1_048_576).toFixed(0)} MB (${packet >= 4_000_000 ? "enough for a picture" : "TOO SMALL for a picture"})`);
  say("Strictness", facts.mode || "(none)");
  // Each running copy of the app keeps up to MYSQL_POOL_SIZE connections open (five unless set).
  say("Connections allowed", `${Number(facts.mine) || "no limit of its own for"} this user, ${facts.everyones} on the server`);
  say("Idle connections dropped", `after ${facts.idle} seconds`);
  const tables = ((await conn.query("show tables"))[0] as Record<string, string>[]).map((row) => Object.values(row)[0]);
  say("Tables there now", tables.length ? tables.join(", ") : "none: the database is empty");
  await conn.end();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
