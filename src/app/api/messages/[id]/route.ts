import { unsay } from "@/server/chat";
import { endpoint, signedIn } from "@/server/http";

export const DELETE = endpoint<{ id: string }>(async ({ params, db, user }) => {
  await unsay(db, params.id, signedIn(user).id);
});
