import type { SessionUser } from "./auth";
import { getDb } from "./db";
import type { Db } from "./db/types";
import { currentUser } from "./session";
import { holdsSecret } from "./upkeep";
import { AppError } from "./util";

// Shared wrapping for the small JSON endpoints the pages call.

interface Call<P> {
  req: Request;
  params: P;
  db: Db;
  user: SessionUser | null;
}

/** A request that changes something must come from one of this site's own pages. */
function assertSameSite(req: Request): void {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let from: string | null = null;
  try {
    from = origin ? new URL(origin).host : null;
  } catch {
    from = null;
  }
  if (!from || !host || from !== host) throw new AppError(403, "That request didn’t come from this site.");
}

export function endpoint<P = Record<string, never>>(run: (call: Call<P>) => Promise<unknown>) {
  return async (req: Request, ctx: { params: Promise<P> }): Promise<Response> => {
    try {
      assertSameSite(req);
      const result = await run({ req, params: await ctx.params, db: await getDb(), user: await currentUser() });
      if (result instanceof Response) return result;
      return Response.json(result ?? { ok: true }, { headers: { "cache-control": "no-store" } });
    } catch (e) {
      if (e instanceof AppError) return Response.json({ error: e.message }, { status: e.status, headers: { "cache-control": "no-store" } });
      console.error(e);
      return Response.json({ error: "Something went wrong. Try again in a moment." }, { status: 500 });
    }
  };
}

/**
 * Wrapping for the few endpoints that are not called by the site's pages but
 * by a schedule, or by whoever runs the site. Nobody is signed in; the
 * caller must instead hold one of the named secrets.
 */
export function upkeep(secrets: string[], run: (call: { req: Request; db: Db }) => Promise<unknown>) {
  return async (req: Request): Promise<Response> => {
    const headers = { "cache-control": "no-store" };
    if (!holdsSecret(req, secrets)) return Response.json({ error: "Not allowed." }, { status: 401, headers });
    try {
      return Response.json((await run({ req, db: await getDb() })) ?? { ok: true }, { headers });
    } catch (e) {
      if (e instanceof AppError) return Response.json({ error: e.message }, { status: e.status, headers });
      console.error(e);
      return Response.json({ error: "Something went wrong." }, { status: 500, headers });
    }
  };
}

export function signedIn(user: SessionUser | null): SessionUser {
  if (!user) throw new AppError(401, "Sign in first.");
  return user;
}

export async function jsonBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await req.json();
    if (body && typeof body === "object" && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    // fall through
  }
  throw new AppError(400, "That request couldn’t be read.");
}
