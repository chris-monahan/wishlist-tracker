import { beforeEach, describe, expect, it } from "vitest";
import {
  changePassword,
  createSession,
  currentInvite,
  destroySession,
  finishPasswordReset,
  getSessionUser,
  inviteIsValid,
  joinWithInvite,
  needsSetup,
  replaceInvite,
  resetIsValid,
  setUp,
  signIn,
  startPasswordReset,
} from "@/server/auth";
import { openMemory } from "@/server/db";
import { PASSWORD, world, type World } from "./helpers";

const OTHER_PASSWORD = "a different long one";
let w: World;

beforeEach(async () => {
  w = await world();
});

describe("setting up", () => {
  it("is needed once, makes the first person the one who looks after the join link", async () => {
    const { db } = await openMemory();
    expect(await needsSetup(db)).toBe(true);
    const first = await setUp(db, { name: "  Ada   Lovelace ", email: " Ada@Example.Test ", password: PASSWORD });
    expect(first).toMatchObject({ name: "Ada Lovelace", email: "ada@example.test", isAdmin: true });
    expect(await needsSetup(db)).toBe(false);
    await expect(setUp(db, { name: "Mallory", email: "m@example.test", password: PASSWORD })).rejects.toMatchObject({ status: 409 });
  });

  it("turns down a weak password or a bad email address", async () => {
    const { db } = await openMemory();
    await expect(setUp(db, { name: "Ada", email: "ada@example.test", password: "short" })).rejects.toMatchObject({ status: 400 });
    await expect(setUp(db, { name: "Ada", email: "not an address", password: PASSWORD })).rejects.toMatchObject({ status: 400 });
    expect(await needsSetup(db)).toBe(true);
  });
});

describe("the join link", () => {
  it("lets its holder make an account, once per email address", async () => {
    const token = (await currentInvite(w.db))!;
    expect(w.ben.isAdmin).toBe(false);
    await expect(joinWithInvite(w.db, token, { name: "Ben again", email: "BEN@example.test", password: PASSWORD })).rejects.toMatchObject({ status: 409 });
  });

  it("stops working when replaced, and only the first person can replace it", async () => {
    const old = (await currentInvite(w.db))!;
    await expect(replaceInvite(w.db, w.ben)).rejects.toMatchObject({ status: 403 });
    const fresh = await replaceInvite(w.db, w.ada);
    expect(fresh).not.toBe(old);
    expect(await inviteIsValid(w.db, old)).toBe(false);
    expect(await inviteIsValid(w.db, fresh)).toBe(true);
    await expect(joinWithInvite(w.db, old, { name: "Dee", email: "dee@example.test", password: PASSWORD })).rejects.toMatchObject({ status: 404 });
  });
});

describe("signing in", () => {
  it("accepts the right password, whatever the capitals in the email address", async () => {
    expect(await signIn(w.db, " Ben@Example.test", PASSWORD, "test")).toMatchObject({ id: w.ben.id });
  });

  it("gives the same refusal for a wrong password and an unknown address", async () => {
    const wrong = await signIn(w.db, "ben@example.test", "not the password", "test").catch((e) => e);
    const unknown = await signIn(w.db, "nobody@example.test", PASSWORD, "test").catch((e) => e);
    expect(wrong).toMatchObject({ status: 401 });
    expect(unknown.message).toBe(wrong.message);
  });

  it("stops listening after repeated wrong guesses, even to the right password", async () => {
    for (let i = 0; i < 8; i++) await signIn(w.db, "ben@example.test", `guess ${i}`, "test").catch(() => {});
    await expect(signIn(w.db, "ben@example.test", PASSWORD, "test")).rejects.toMatchObject({ status: 429 });
    expect(await signIn(w.db, "cleo@example.test", PASSWORD, "test")).toMatchObject({ id: w.cleo.id });
  });

  it("remembers a session until it is ended", async () => {
    const { token } = await createSession(w.db, w.ben.id);
    expect(await getSessionUser(w.db, token)).toMatchObject({ id: w.ben.id, name: "Ben" });
    expect(await getSessionUser(w.db, "made-up")).toBeNull();
    await destroySession(w.db, token);
    expect(await getSessionUser(w.db, token)).toBeNull();
  });
});

describe("a forgotten password", () => {
  it("can be replaced through a link that works once and signs out old sessions", async () => {
    const { token: session } = await createSession(w.db, w.ben.id);
    const reset = (await startPasswordReset(w.db, "ben@example.test"))!;
    expect(reset.email).toBe("ben@example.test");
    expect(await resetIsValid(w.db, reset.token)).toBe(true);
    await finishPasswordReset(w.db, reset.token, OTHER_PASSWORD);
    expect(await getSessionUser(w.db, session)).toBeNull();
    await expect(signIn(w.db, "ben@example.test", PASSWORD, "test")).rejects.toMatchObject({ status: 401 });
    expect(await signIn(w.db, "ben@example.test", OTHER_PASSWORD, "test")).toMatchObject({ id: w.ben.id });
    await expect(finishPasswordReset(w.db, reset.token, PASSWORD)).rejects.toMatchObject({ status: 410 });
  });

  it("makes no link for an address with no account, and only a few an hour for one with", async () => {
    expect(await startPasswordReset(w.db, "nobody@example.test")).toBeNull();
    for (let i = 0; i < 3; i++) expect(await startPasswordReset(w.db, "ben@example.test")).not.toBeNull();
    expect(await startPasswordReset(w.db, "ben@example.test")).toBeNull();
  });
});

describe("changing a password", () => {
  it("needs the current one and signs out other devices", async () => {
    const here = await createSession(w.db, w.ben.id);
    const elsewhere = await createSession(w.db, w.ben.id);
    await expect(changePassword(w.db, w.ben.id, "wrong", OTHER_PASSWORD, here.token)).rejects.toMatchObject({ status: 403 });
    await changePassword(w.db, w.ben.id, PASSWORD, OTHER_PASSWORD, here.token);
    expect(await getSessionUser(w.db, here.token)).not.toBeNull();
    expect(await getSessionUser(w.db, elsewhere.token)).toBeNull();
  });
});
