import { cookies, headers } from "next/headers";
import { cache } from "react";
import { createSession, destroySession, getSessionUser, type SessionUser } from "./auth";
import { getDb } from "./db";

// Ties a signed-in account to the visitor's browser with a cookie. The cookie
// holds a random token and nothing else; scripts in the page cannot read it.

const COOKIE = "wishlist_session";

/** The signed-in person for this request, or null. Looked up once per request. */
export const currentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return getSessionUser(await getDb(), token);
});

export async function sessionToken(): Promise<string | undefined> {
  return (await cookies()).get(COOKIE)?.value;
}

export async function startSession(userId: string): Promise<void> {
  const { token, expires } = await createSession(await getDb(), userId);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expires),
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  await destroySession(await getDb(), jar.get(COOKIE)?.value);
  jar.delete(COOKIE);
}

/** Where a request came from, as far as that can be known. Used only to slow down guessing. */
export async function requestOrigin(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/** The address this site is being visited at, for links sent by email. */
export async function siteAddress(): Promise<string> {
  const fixed = process.env.SITE_URL?.trim().replace(/\/+$/, "");
  if (fixed) return fixed;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}
