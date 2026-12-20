import { randomId } from "@/lib/text";
import type { EntryDraft, Person } from "@/lib/types";
import { currentInvite, joinWithInvite, setUp, type SessionUser } from "@/server/auth";
import { openMemory } from "@/server/db";
import type { Db } from "@/server/db/types";
import { emptyScratch } from "./scratch";

// Made up for the tests; no real account uses it.
export const PASSWORD = "correct horse battery";

export interface World {
  db: Db;
  /** The first person, who set things up. */
  ada: SessionUser;
  ben: SessionUser;
  cleo: SessionUser;
}

/**
 * An empty database for one test: held in memory, unless the tests are being
 * run against a real MySQL server (`npm run test:mysql`).
 */
export const emptyDb = (): Promise<{ db: Db }> => (process.env.TEST_DATABASE === "mysql" ? emptyScratch() : openMemory());

export async function world(): Promise<World> {
  const { db } = await emptyDb();
  const ada = await setUp(db, { name: "Ada", email: "ada@example.test", password: PASSWORD });
  const token = (await currentInvite(db))!;
  const ben = await joinWithInvite(db, token, { name: "Ben", email: "ben@example.test", password: PASSWORD });
  const cleo = await joinWithInvite(db, token, { name: "Cleo", email: "cleo@example.test", password: PASSWORD });
  return { db, ada, ben, cleo };
}

export const person = (u: SessionUser): Person => ({ id: u.id, name: u.name });

export function gift(title: string, more: Partial<EntryDraft> = {}): EntryDraft {
  return { id: randomId(), kind: "gift", title, body: "", image: null, ...more };
}

export function note(body: string): EntryDraft {
  return { id: randomId(), kind: "note", title: "", body, image: null };
}
