import Link from "next/link";
import { resetAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { PageHead, SiteStrip } from "@/components/SiteStrip";
import { resetIsValid } from "@/server/auth";
import { getDb } from "@/server/db";

export const metadata = { title: "Choose a new password" };

export default async function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!(await resetIsValid(await getDb(), token))) {
    return (
      <main>
        <SiteStrip user={null} />
        <PageHead title="That link has expired" />
        <div className="plain">
          <p>They only work for an hour, and only once. You can <Link href="/forgot">ask for another</Link>.</p>
        </div>
      </main>
    );
  }
  return (
    <main>
      <SiteStrip user={null} />
      <PageHead title="Choose a new password" />
      <ActionForm
        action={resetAction}
        hidden={{ token }}
        fields={[{ name: "password", label: "New password", type: "password", autoComplete: "new-password", hint: "At least eight characters." }]}
        submit="Save and sign in"
        prominent
      />
    </main>
  );
}
