import { createConnection } from "mysql2/promise";
import { MARK, scratchServer } from "./scratch";

// Run once before, and once after, the tests against a real MySQL server.
// Before: the database must be empty, or already marked as belonging to a
// test run, or the run is refused. After: every table in it is dropped,
// leaving it as empty as it was found.

const tablesIn = async (conn: Awaited<ReturnType<typeof createConnection>>) =>
  ((await conn.query("show tables"))[0] as Record<string, string>[]).map((row) => Object.values(row)[0]);

export default async function setup() {
  const server = scratchServer();
  const conn = await createConnection(server);
  const before = await tablesIn(conn);
  if (before.length > 0 && !before.includes(MARK)) {
    await conn.end();
    throw new Error(`The database "${server.database}" already has tables in it (${before.join(", ")}) and is not marked as a test database. Refusing to run: the tests would empty it.`);
  }
  await conn.query(`create table if not exists \`${MARK}\` (started_at bigint not null)`);
  await conn.end();
  console.log(`\nTesting against MySQL: ${server.database} on ${server.host}. It will be emptied afterwards.\n`);

  return async () => {
    const end = await createConnection(server);
    const tables = await tablesIn(end);
    // Only ever a database this run marked as its own.
    if (tables.includes(MARK)) {
      await end.query("set foreign_key_checks = 0");
      for (const table of tables) await end.query(`drop table \`${table}\``);
      await end.query("set foreign_key_checks = 1");
    }
    const left = await tablesIn(end);
    await end.end();
    console.log(left.length === 0 ? `\nThe database "${server.database}" is empty again.` : `\nSTILL IN THE DATABASE: ${left.join(", ")}`);
  };
}
