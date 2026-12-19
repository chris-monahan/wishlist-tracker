import Link from "next/link";
import { forgotAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { PageHead, SiteStrip } from "@/components/SiteStrip";

export const metadata = { title: "Forgotten password" };

export default function ForgotPage() {
  return (
    <main>
      <SiteStrip user={null} />
      <PageHead title="Forgotten your password?">
        <p className="byline">Enter the email address you joined with and we’ll send a link to choose a new one.</p>
      </PageHead>
      <ActionForm
        action={forgotAction}
        fields={[{ name: "email", label: "Email address", type: "email", autoComplete: "username" }]}
        submit="Send the link"
        aside={<Link href="/login">Back to sign in</Link>}
      />
    </main>
  );
}
