import { messagesFor, say } from "@/server/chat";
import { endpoint, jsonBody, signedIn } from "@/server/http";

type Params = { id: string };

export const GET = endpoint<Params>(async ({ params, db, user }) => {
  return { messages: await messagesFor(db, params.id, signedIn(user).id) };
});

export const POST = endpoint<Params>(async ({ req, params, db, user }) => {
  const me = signedIn(user);
  await say(db, params.id, me.id, (await jsonBody(req)).body);
  return { messages: await messagesFor(db, params.id, me.id) };
});
