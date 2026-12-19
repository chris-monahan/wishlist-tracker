import { redirect } from "next/navigation";
import { setUpAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { PageHead, SiteStrip } from "@/components/SiteStrip";
import { needsSetup } from "@/server/auth";
import { getDb } from "@/server/db";

export const metadata = { title: "Set up" };
// Whether setup is still needed is a question for the database each time, never for the build.
export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (!(await needsSetup(await getDb()))) redirect("/login");
  return (
    <main>
      <SiteStrip user={null} />
      <PageHead title="Let’s get this set up">
        <p className="byline">You’re the first one here. Make your account, and you’ll get a link to pass on to everyone else.</p>
      </PageHead>
      <ActionForm
        action={setUpAction}
        fields={[
          { name: "name", label: "Your name, as the others know you", autoComplete: "nickname", maxLength: 40 },
          { name: "email", label: "Email address", type: "email", autoComplete: "username", hint: "Only used for signing in, and if you forget your password." },
          { name: "password", label: "Choose a password", type: "password", autoComplete: "new-password", hint: "At least eight characters." },
        ]}
        submit="Start"
        prominent
      />
    </main>
  );
}
