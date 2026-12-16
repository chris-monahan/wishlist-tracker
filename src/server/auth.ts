import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { defaultListTitle } from "@/lib/text";
import { isUniqueViolation } from "./db";
import type { Db, Trx, UsersTable } from "./db/types";
import { createList } from "./lists";
import { AppError, DAY, HOUR, MINUTE, newId, newToken, now, sha256 } from "./util";

// Accounts, sign-in, the join link and password resets. Nothing in here knows
// about cookies or web requests; that is kept in session.ts.

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  isAdmin: boolean;
}

export interface NewAccount {
  name: unknown;
  email: unknown;
  password: unknown;
}

const SESSION_LENGTH = 60 * DAY;
const RESET_LENGTH = HOUR;

/* ---------- passwords ---------- */

const COST = { N: 16384, r: 8, p: 1 };

function derive(password: string, salt: Buffer, cost: { N: number; r: number; p: number }): Promise<Buffer> {
  return new Promise((ok, fail) => scrypt(password.normalize("NFKC"), salt, 32, cost, (err, key) => (err ? fail(err) : ok(key))));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST);
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64url"), key.toString("base64url")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, N, r, p, salt, key] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !key) return false;
  const expected = Buffer.from(key, "base64url");
  const actual = await derive(password, Buffer.from(salt, "base64url"), { N: Number(N), r: Number(r), p: Number(p) });
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/* ---------- what people type ---------- */

export function cleanEmail(raw: unknown): string {
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (email.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError(400, "That doesn’t look like an email address.");
  return email;
}

export function cleanName(raw: unknown): string {
  const name = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
  if (!name) throw new AppError(400, "Tell us what to call you.");
  if (name.length > 40) throw new AppError(400, "That name is a bit long. Forty letters at most.");
  return name;
}

export function cleanPassword(raw: unknown): string {
  const password = typeof raw === "string" ? raw : "";
  if (password.length < 8) throw new AppError(400, "Choose a password of at least eight characters.");
  if (password.length > 200) throw new AppError(400, "That password is too long.");
  return password;
}

const asSessionUser = (u: Pick<UsersTable, "id" | "name" | "email" | "is_admin">): SessionUser => ({ id: u.id, name: u.name, email: u.email, isAdmin: u.is_admin === 1 });

/* ---------- slowing down guessing ---------- */

async function tooMany(db: Db, bucket: string, limit: number, within: number): Promise<boolean> {
  const row = await db
    .selectFrom("attempts")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("bucket", "=", bucket)
    .where("at", ">", now() - within)
    .executeTakeFirst();
  return Number(row?.n ?? 0) >= limit;
}

async function noteAttempt(db: Db, bucket: string): Promise<void> {
  await db.insertInto("attempts").values({ id: newId(), bucket, at: now() }).execute();
  await db.deleteFrom("attempts").where("at", "<", now() - DAY).execute();
}

/* ---------- creating accounts ---------- */

async function createUser(trx: Trx, input: NewAccount, isAdmin: boolean): Promise<UsersTable> {
  const user: UsersTable = {
    id: newId(),
    name: cleanName(input.name),
    email: cleanEmail(input.email),
    password_hash: await hashPassword(cleanPassword(input.password)),
    is_admin: isAdmin ? 1 : 0,
    created_at: now(),
  };
  try {
    await trx.insertInto("users").values(user).execute();
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError(409, "There’s already an account with that email address. Try signing in instead.");
    throw e;
  }
  return user;
}

export async function needsSetup(db: Db): Promise<boolean> {
  return (await db.selectFrom("users").select("id").limit(1).executeTakeFirst()) == null;
}

/** Creates the first account, which looks after the join link, and the group everyone joins. */
export async function setUp(db: Db, input: NewAccount): Promise<SessionUser> {
  return db.transaction().execute(async (trx) => {
    if (await trx.selectFrom("users").select("id").limit(1).executeTakeFirst()) throw new AppError(409, "This has already been set up. Sign in instead.");
    const user = await createUser(trx, input, true);
    const groupId = newId();
    await trx.insertInto("groups").values({ id: groupId, name: "Everyone", is_everyone: 1, created_at: now() }).execute();
    await trx.insertInto("group_members").values({ group_id: groupId, user_id: user.id, joined_at: now() }).execute();
    await trx.insertInto("invites").values({ token: newToken(), group_id: groupId, created_by: user.id, created_at: now(), revoked_at: null }).execute();
    await createList(trx, user.id, { title: defaultListTitle(user.name), forSelf: true });
    return asSessionUser(user);
  });
}

/* ---------- the join link ---------- */

export async function inviteIsValid(db: Db, token: string): Promise<boolean> {
  if (!token || token.length > 100) return false;
  const row = await db.selectFrom("invites").select("token").where("token", "=", token).where("revoked_at", "is", null).executeTakeFirst();
  return row != null;
}

export async function joinWithInvite(db: Db, token: string, input: NewAccount): Promise<SessionUser> {
  return db.transaction().execute(async (trx) => {
    const invite = await trx.selectFrom("invites").select("group_id").where("token", "=", token).where("revoked_at", "is", null).executeTakeFirst();
    if (!invite) throw new AppError(404, "That link doesn’t work any more. Ask for a new one.");
    const user = await createUser(trx, input, false);
    await trx.insertInto("group_members").values({ group_id: invite.group_id, user_id: user.id, joined_at: now() }).execute();
    await createList(trx, user.id, { title: defaultListTitle(user.name), forSelf: true });
    return asSessionUser(user);
  });
}

export async function currentInvite(db: Db): Promise<string | null> {
  const row = await db
    .selectFrom("invites")
    .innerJoin("groups", "groups.id", "invites.group_id")
    .select("invites.token")
    .where("groups.is_everyone", "=", 1)
    .where("invites.revoked_at", "is", null)
    .orderBy("invites.created_at", "desc")
    .executeTakeFirst();
  return row?.token ?? null;
}

/** Stops the old join link working and makes a new one. People who already joined are unaffected. */
export async function replaceInvite(db: Db, user: SessionUser): Promise<string> {
  if (!user.isAdmin) throw new AppError(403, "Only the person who set this up can change the link.");
  return db.transaction().execute(async (trx) => {
    const group = await trx.selectFrom("groups").select("id").where("is_everyone", "=", 1).executeTakeFirstOrThrow();
    await trx.updateTable("invites").set({ revoked_at: now() }).where("group_id", "=", group.id).where("revoked_at", "is", null).execute();
    const token = newToken();
    await trx.insertInto("invites").values({ token, group_id: group.id, created_by: user.id, created_at: now(), revoked_at: null }).execute();
    return token;
  });
}

/* ---------- signing in and out ---------- */

const WRONG = "That email address and password don’t match.";
const SLOW_DOWN = "Too many tries. Wait a few minutes and try again.";

export async function signIn(db: Db, rawEmail: unknown, rawPassword: unknown, from: string): Promise<SessionUser> {
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase().slice(0, 191) : "";
  const password = typeof rawPassword === "string" ? rawPassword.slice(0, 200) : "";
  const buckets = [`signin:${email}`, `signin-from:${from}`];
  if ((await tooMany(db, buckets[0], 8, 15 * MINUTE)) || (await tooMany(db, buckets[1], 40, 15 * MINUTE))) throw new AppError(429, SLOW_DOWN);

  const user = await db.selectFrom("users").selectAll().where("email", "=", email).executeTakeFirst();
  // Checked against a stand-in when there is no such account, so the time taken doesn't give that away.
  const ok = await verifyPassword(password, user?.password_hash ?? STAND_IN);
  if (!user || !ok) {
    for (const bucket of buckets) await noteAttempt(db, bucket);
    throw new AppError(401, WRONG);
  }
  return asSessionUser(user);
}

const STAND_IN = "scrypt$16384$8$1$c3RhbmQtaW4tc2FsdC1ub3QtdXNlZA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

/** Returns the token to put in the visitor's cookie. Only its hash is stored. */
export async function createSession(db: Db, userId: string): Promise<{ token: string; expires: number }> {
  const token = newToken();
  const expires = now() + SESSION_LENGTH;
  await db.insertInto("sessions").values({ id: sha256(token), user_id: userId, expires_at: expires, created_at: now() }).execute();
  return { token, expires };
}

export async function getSessionUser(db: Db, token: string | undefined): Promise<SessionUser | null> {
  if (!token || token.length > 100) return null;
  const row = await db
    .selectFrom("sessions")
    .innerJoin("users", "users.id", "sessions.user_id")
    .select(["users.id", "users.name", "users.email", "users.is_admin", "sessions.expires_at"])
    .where("sessions.id", "=", sha256(token))
    .executeTakeFirst();
  if (!row || row.expires_at < now()) return null;
  return asSessionUser(row);
}

export async function destroySession(db: Db, token: string | undefined): Promise<void> {
  if (token) await db.deleteFrom("sessions").where("id", "=", sha256(token)).execute();
}

/* ---------- forgotten passwords ---------- */

/**
 * Makes a reset link for the account with this email address, if there is one.
 * Returns null otherwise; the caller should tell the visitor the same thing
 * either way.
 */
export async function startPasswordReset(db: Db, rawEmail: unknown): Promise<{ token: string; email: string; name: string } | null> {
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase().slice(0, 191) : "";
  if (!email) return null;
  const bucket = `reset:${email}`;
  if (await tooMany(db, bucket, 3, HOUR)) return null;
  await noteAttempt(db, bucket);
  const user = await db.selectFrom("users").select(["id", "email", "name"]).where("email", "=", email).executeTakeFirst();
  if (!user) return null;
  const token = newToken();
  await db.deleteFrom("password_resets").where("user_id", "=", user.id).execute();
  await db.insertInto("password_resets").values({ id: sha256(token), user_id: user.id, expires_at: now() + RESET_LENGTH }).execute();
  return { token, email: user.email, name: user.name };
}

export async function resetIsValid(db: Db, token: string): Promise<boolean> {
  if (!token || token.length > 100) return false;
  const row = await db.selectFrom("password_resets").select("expires_at").where("id", "=", sha256(token)).executeTakeFirst();
  return row != null && row.expires_at > now();
}

/** Sets a new password and signs the account out everywhere. */
export async function finishPasswordReset(db: Db, token: string, rawPassword: unknown): Promise<SessionUser> {
  const password = cleanPassword(rawPassword);
  const reset = await db.selectFrom("password_resets").selectAll().where("id", "=", sha256(token)).executeTakeFirst();
  if (!reset || reset.expires_at < now()) throw new AppError(410, "That link has expired. Ask for a new one.");
  const hash = await hashPassword(password);
  await db.transaction().execute(async (trx) => {
    await trx.updateTable("users").set({ password_hash: hash }).where("id", "=", reset.user_id).execute();
    await trx.deleteFrom("password_resets").where("user_id", "=", reset.user_id).execute();
    await trx.deleteFrom("sessions").where("user_id", "=", reset.user_id).execute();
  });
  const user = await db.selectFrom("users").selectAll().where("id", "=", reset.user_id).executeTakeFirstOrThrow();
  return asSessionUser(user);
}

/* ---------- your own details ---------- */

export async function changeName(db: Db, userId: string, rawName: unknown): Promise<void> {
  await db.updateTable("users").set({ name: cleanName(rawName) }).where("id", "=", userId).execute();
}

/** Changes the password and signs out every other device. */
export async function changePassword(db: Db, userId: string, rawCurrent: unknown, rawNext: unknown, keepToken: string | undefined): Promise<void> {
  const user = await db.selectFrom("users").select("password_hash").where("id", "=", userId).executeTakeFirstOrThrow();
  if (!(await verifyPassword(typeof rawCurrent === "string" ? rawCurrent : "", user.password_hash))) throw new AppError(403, "That isn’t your current password.");
  const hash = await hashPassword(cleanPassword(rawNext));
  await db.updateTable("users").set({ password_hash: hash }).where("id", "=", userId).execute();
  let stale = db.deleteFrom("sessions").where("user_id", "=", userId);
  if (keepToken) stale = stale.where("id", "!=", sha256(keepToken));
  await stale.execute();
}
