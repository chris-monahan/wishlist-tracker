import { acknowledgeChange } from "@/server/claims";
import { endpoint, signedIn } from "@/server/http";

export const POST = endpoint<{ id: string }>(async ({ params, db, user }) => {
  await acknowledgeChange(db, params.id, signedIn(user).id);
});
