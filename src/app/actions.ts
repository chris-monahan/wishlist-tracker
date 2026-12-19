"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { changeName, changePassword, finishPasswordReset, joinWithInvite, replaceInvite, setUp, signIn, startPasswordReset } from "@/server/auth";
import { getDb } from "@/server/db";
import { createList, getListBySlug, restoreEntry } from "@/server/lists";
import { sendMail } from "@/server/mail";
import { currentUser, endSession, requestOrigin, sessionToken, siteAddress, startSession } from "@/server/session";
import { AppError } from "@/server/util";

// What the forms on the site submit to.

export type FormState = { error?: string; done?: string } | null;

/** Runs a form's work, turning an expected refusal into a message for the form. */
async function attempt<T>(run: () => Promise<T>): Promise<{ value: T } | { state: FormState }> {
  try {
    return { value: await run() };
  } catch (e) {
    if (e instanceof AppError) return { state: { error: e.message } };
    console.error(e);
    return { state: { error: "Something went wrong. Try again in a moment." } };
  }
}

/** Only ever send people to a page on this site. */
function safeNext(raw: FormDataEntryValue | null): string {
  const next = typeof raw === "string" ? raw : "";
  return /^\/(?![/\\])/.test(next) ? next : "/";
}

export async function signInAction(_prev: FormState, form: FormData): Promise<FormState> {
  const result = await attempt(async () => {
    const user = await signIn(await getDb(), form.get("email"), form.get("password"), await requestOrigin());
    await startSession(user.id);
  });
  if ("state" in result) return result.state;
  redirect(safeNext(form.get("next")));
}

export async function setUpAction(_prev: FormState, form: FormData): Promise<FormState> {
  const result = await attempt(async () => {
    const user = await setUp(await getDb(), { name: form.get("name"), email: form.get("email"), password: form.get("password") });
    await startSession(user.id);
  });
  if ("state" in result) return result.state;
  redirect("/");
}

export async function joinAction(_prev: FormState, form: FormData): Promise<FormState> {
  const result = await attempt(async () => {
    const user = await joinWithInvite(await getDb(), String(form.get("token") ?? ""), { name: form.get("name"), email: form.get("email"), password: form.get("password") });
    await startSession(user.id);
  });
  if ("state" in result) return result.state;
  redirect("/");
}

export async function signOutAction(): Promise<void> {
  await endSession();
  redirect("/login");
}

export async function forgotAction(_prev: FormState, form: FormData): Promise<FormState> {
  const result = await attempt(async () => {
    const reset = await startPasswordReset(await getDb(), form.get("email"));
    if (!reset) return;
    const link = `${await siteAddress()}/reset/${reset.token}`;
    await sendMail({
      to: reset.email,
      subject: "Choose a new wish list password",
      text: `Hello ${reset.name},\n\nSomeone asked to reset the password for your wish list account. To choose a new one, open this link within the next hour:\n\n${link}\n\nIf that wasn’t you, ignore this email and nothing will change.\n`,
    });
  });
  if ("state" in result) return result.state;
  // The same answer whether or not the address has an account.
  return { done: "If there’s an account with that address, an email is on its way with a link to choose a new password. It works for an hour." };
}

export async function resetAction(_prev: FormState, form: FormData): Promise<FormState> {
  const result = await attempt(async () => {
    const user = await finishPasswordReset(await getDb(), String(form.get("token") ?? ""), form.get("password"));
    await startSession(user.id);
  });
  if ("state" in result) return result.state;
  redirect("/");
}

export async function createListAction(_prev: FormState, form: FormData): Promise<FormState> {
  const result = await attempt(async () => {
    const user = await currentUser();
    if (!user) throw new AppError(401, "Sign in first.");
    return createList(await getDb(), user.id, { title: form.get("title"), forSelf: form.get("for") !== "other" });
  });
  if ("state" in result) return result.state;
  redirect(`/lists/${result.value.slug}`);
}

/** Puts a removed gift back on its list. Used by the buttons on a list's page of removed gifts. */
export async function restoreEntryAction(slug: string, entryId: string): Promise<void> {
  const user = await currentUser();
  if (!user) redirect("/login");
  const db = await getDb();
  const list = await getListBySlug(db, slug);
  if (!list) redirect("/");
  try {
    await restoreEntry(db, list, user.id, entryId);
  } catch (e) {
    // Already put back, perhaps from another tab: showing the page again is answer enough.
    if (!(e instanceof AppError)) throw e;
  }
  revalidatePath(`/lists/${slug}`, "layout");
  redirect(`/lists/${slug}/removed`);
}

export async function changeNameAction(_prev: FormState, form: FormData): Promise<FormState> {
  const result = await attempt(async () => {
    const user = await currentUser();
    if (!user) throw new AppError(401, "Sign in first.");
    await changeName(await getDb(), user.id, form.get("name"));
  });
  if ("state" in result) return result.state;
  revalidatePath("/", "layout");
  return { done: "Saved." };
}

export async function changePasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  const result = await attempt(async () => {
    const user = await currentUser();
    if (!user) throw new AppError(401, "Sign in first.");
    await changePassword(await getDb(), user.id, form.get("current"), form.get("password"), await sessionToken());
  });
  if ("state" in result) return result.state;
  return { done: "Password changed. Anywhere else you were signed in has been signed out." };
}

export async function replaceInviteAction(_prev: FormState, _form: FormData): Promise<FormState> {
  const result = await attempt(async () => {
    const user = await currentUser();
    if (!user) throw new AppError(401, "Sign in first.");
    await replaceInvite(await getDb(), user);
  });
  if ("state" in result) return result.state;
  revalidatePath("/settings");
  return { done: "The old link no longer works. Here is the new one." };
}
