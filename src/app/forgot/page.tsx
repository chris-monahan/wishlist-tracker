import Link from "next/link";
import { forgotAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { Slip } from "@/components/Slip";

export const metadata = { title: "Forgotten password" };

export default function ForgotPage() {
  return (
    <Slip user={null} title="Forgotten your password?" lead="Enter the email address you joined with and we’ll send a link to choose a new one.">
      <ActionForm
        action={forgotAction}
        fields={[{ name: "email", label: "Email address", type: "email", autoComplete: "username" }]}
        submit="Send the link"
        aside={<Link href="/login">Back to sign in</Link>}
      />
    </Slip>
  );
}
