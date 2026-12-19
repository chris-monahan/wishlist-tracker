import Link from "next/link";
import { redirect } from "next/navigation";
import { createListAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { PageHead, SiteStrip } from "@/components/SiteStrip";
import { currentUser } from "@/server/session";

export const metadata = { title: "A new list" };

export default async function NewListPage() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/new");
  return (
    <main>
      <SiteStrip user={user} />
      <PageHead title="A new list" />
      <ActionForm
        action={createListAction}
        fields={[{ name: "title", label: "What’s it called?", hint: "A birthday list, a list for the little one… You can change this later." }]}
        submit="Start writing"
        prominent
        aside={<Link href="/">Never mind</Link>}
      >
        <fieldset className="choices">
          <legend>Who is it for?</legend>
          <label className="choice">
            <input type="radio" name="for" value="me" defaultChecked />
            <b>Me</b>
            <span>You won’t be shown what anyone has claimed, so it stays a surprise.</span>
          </label>
          <label className="choice">
            <input type="radio" name="for" value="other" />
            <b>Someone else</b>
            <span>A child, say, or anyone who won’t be signing in. You’ll see what’s been claimed like everyone else, and can claim things yourself.</span>
          </label>
          <p className="hint">This can’t be changed once the list is made.</p>
        </fieldset>
      </ActionForm>
    </main>
  );
}
