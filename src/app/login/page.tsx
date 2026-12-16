import Link from "next/link";
import { redirect } from "next/navigation";
import { signInAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { PageHead, SiteStrip } from "@/components/SiteStrip";
import { needsSetup } from "@/server/auth";
import { getDb } from "@/server/db";
import { currentUser } from "@/server/session";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await currentUser()) redirect("/");
  if (await needsSetup(await getDb())) redirect("/setup");
  return (
    <main>
      <SiteStrip user={null} />
      <PageHead title="Sign in" />
      <ActionForm
        action={signInAction}
        hidden={{ next: next ?? "/" }}
        fields={[
          { name: "email", label: "Email address", type: "email", autoComplete: "username" },
          { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
        ]}
        submit="Sign in"
        prominent
        aside={<Link href="/forgot">Forgotten your password?</Link>}
      >
        <p className="hint">New here? Ask whoever told you about this for the link to join.</p>
      </ActionForm>
    </main>
  );
}
