import Link from "next/link";
import { redirect } from "next/navigation";
import { joinAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { PageHead, SiteStrip } from "@/components/SiteStrip";
import { inviteIsValid } from "@/server/auth";
import { getDb } from "@/server/db";
import { currentUser } from "@/server/session";

export const metadata = { title: "Join in" };

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (await currentUser()) redirect("/");
  if (!(await inviteIsValid(await getDb(), token))) {
    return (
      <main>
        <SiteStrip user={null} />
        <PageHead title="That link doesn’t work any more" />
        <div className="plain">
          <p>Ask whoever sent it for a new one. If you’ve already joined, you can <Link href="/login">sign in</Link>.</p>
        </div>
      </main>
    );
  }
  return (
    <main>
      <SiteStrip user={null} />
      <PageHead title="Join in">
        <p className="byline">Make a wish list of your own, and see everyone else’s.</p>
      </PageHead>
      <ActionForm
        action={joinAction}
        hidden={{ token }}
        fields={[
          { name: "name", label: "Your name, as the others know you", autoComplete: "nickname", maxLength: 40 },
          { name: "email", label: "Email address", type: "email", autoComplete: "username", hint: "Only used for signing in, and if you forget your password." },
          { name: "password", label: "Choose a password", type: "password", autoComplete: "new-password", hint: "At least eight characters." },
        ]}
        submit="Join"
        prominent
        aside={<Link href="/login">Already joined? Sign in</Link>}
      />
    </main>
  );
}
