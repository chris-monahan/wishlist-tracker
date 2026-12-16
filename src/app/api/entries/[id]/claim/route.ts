import { claimEntry, unclaimEntry } from "@/server/claims";
import { endpoint, signedIn } from "@/server/http";

type Params = { id: string };

export const POST = endpoint<Params>(async ({ params, db, user }) => {
  await claimEntry(db, params.id, signedIn(user).id);
});

export const DELETE = endpoint<Params>(async ({ params, db, user }) => {
  await unclaimEntry(db, params.id, signedIn(user).id);
});
