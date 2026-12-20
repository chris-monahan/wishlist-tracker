import { afterEach, describe, expect, it, vi } from "vitest";
import { checkingPool, getHandle, mysqlServer } from "@/server/db";
import { emptyDb } from "./helpers";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("being told where the MySQL server is", () => {
  const told = (settings: Record<string, string>) => {
    for (const name of ["DATABASE_URL", "MYSQL_HOST", "MYSQL_PORT", "MYSQL_DATABASE", "MYSQL_USER", "MYSQL_PASSWORD", "MYSQL_SSL"]) vi.stubEnv(name, settings[name] ?? "");
    return mysqlServer();
  };
  // Made up for these tests. The password has the characters that cannot sit in an address as they are.
  const parts = { MYSQL_HOST: "db.example.test", MYSQL_DATABASE: "wishlist", MYSQL_USER: "someone", MYSQL_PASSWORD: "p@ss/w:rd#1?" };

  it("is nowhere when nothing is set, which means the local file", () => {
    expect(told({})).toBeNull();
  });

  it("takes the server as its parts, with the password exactly as it is", () => {
    expect(told(parts)).toEqual({ host: "db.example.test", port: 3306, database: "wishlist", user: "someone", password: "p@ss/w:rd#1?" });
    expect(told({ ...parts, MYSQL_PORT: "3307" })).toMatchObject({ port: 3307 });
  });

  it("says so if some of the parts are missing", () => {
    expect(() => told({ MYSQL_HOST: "db.example.test", MYSQL_USER: "someone" })).toThrow("MYSQL_DATABASE");
  });

  it("takes a single address instead, and prefers it", () => {
    expect(told({ DATABASE_URL: "mysql://someone:secret@db.example.test:3306/wishlist" })).toEqual({ uri: "mysql://someone:secret@db.example.test:3306/wishlist" });
    expect(told({ ...parts, DATABASE_URL: "mysql://other@elsewhere.example.test/x" })).toEqual({ uri: "mysql://other@elsewhere.example.test/x" });
    expect(() => told({ DATABASE_URL: "postgres://db.example.test/wishlist" })).toThrow("mysql://");
  });

  it("encrypts the connection only when asked to", () => {
    expect(told({ ...parts, MYSQL_SSL: "true" })).toMatchObject({ ssl: { rejectUnauthorized: true } });
    expect(told({ ...parts, MYSQL_SSL: "yes" })).not.toHaveProperty("ssl");
  });
});

describe("a pool that tries a quiet connection before using it", () => {
  const line = () => ({
    alive: true,
    tried: 0,
    destroyed: false,
    ping(done: (err: unknown) => void) {
      this.tried += 1;
      done(this.alive ? null : new Error("The server closed the connection."));
    },
    destroy() {
      this.destroyed = true;
    },
  });
  type Line = ReturnType<typeof line>;
  /** Stands in for the real pool: hands out whatever is next in the queue. */
  const poolOf = (queue: Line[]) =>
    checkingPool<Line>({
      getConnection: (done) => done(null, queue.shift()!),
      end: (done) => done(null),
    });
  const take = (pool: ReturnType<typeof poolOf>) => new Promise<unknown>((ok, fail) => pool.getConnection((err, conn) => (err ? fail(err) : ok(conn))));

  it("hands over a new connection, and one used a moment ago, without a word", async () => {
    const a = line();
    const pool = poolOf([a, a]);
    expect(await take(pool)).toBe(a);
    expect(await take(pool)).toBe(a);
    expect(a.tried).toBe(0);
  });

  it("tries one that has sat quiet, and uses it if the server still answers", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const a = line();
    const pool = poolOf([a, a]);
    await take(pool);
    vi.setSystemTime(Date.now() + 30_000);
    expect(await take(pool)).toBe(a);
    expect(a.tried).toBe(1);
    expect(a.destroyed).toBe(false);
  });

  it("throws away one the server has dropped, and hands over another", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const a = line();
    const b = line();
    const pool = poolOf([a, a, b]);
    await take(pool);
    // As after a serverless host has frozen the program for a while: time has passed and nothing was heard.
    vi.setSystemTime(Date.now() + 30_000);
    a.alive = false;
    expect(await take(pool)).toBe(b);
    expect(a.destroyed).toBe(true);
    expect(b.tried).toBe(0);
  });
});

// Only when the tests are being run against a real server: `npm run test:mysql`.
describe.runIf(process.env.TEST_DATABASE === "mysql")("the app’s own way in to MySQL", () => {
  it("connects with the settings as they are given, and finds its tables there", async () => {
    await emptyDb();
    const { db, dialect } = await getHandle();
    expect(dialect).toBe("mysql");
    expect(await db.selectFrom("users").select("id").execute()).toEqual([]);
    await db.destroy();
  });
});
