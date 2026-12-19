import { redirect } from "next/navigation";
import { changeNameAction, changePasswordAction, replaceInviteAction, signOutAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { CopyBox } from "@/components/CopyBox";
import { PageHead, SiteStrip } from "@/components/SiteStrip";
import { currentInvite } from "@/server/auth";
import { getDb } from "@/server/db";
import { mailIsConfigured } from "@/server/mail";
import { currentUser, siteAddress } from "@/server/session";

export const metadata = { title: "Your details" };

export default async function SettingsPage() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/settings");
  const invite = user.isAdmin ? await currentInvite(await getDb()) : null;
  return (
    <main>
      <SiteStrip user={user} />
      <PageHead title="Your details">
        <p className="byline">Signed in as {user.email}</p>
      </PageHead>
      <div className="form">
        <ActionForm bare action={changeNameAction} fields={[{ name: "name", label: "Your name, as the others know you", defaultValue: user.name, autoComplete: "nickname", maxLength: 40 }]} submit="Save name" />

        <h2>Password</h2>
        <ActionForm
          bare
          action={changePasswordAction}
          fields={[
            { name: "current", label: "Current password", type: "password", autoComplete: "current-password" },
            { name: "password", label: "New password", type: "password", autoComplete: "new-password", hint: "At least eight characters." },
          ]}
          submit="Change password"
        />

        {invite && (
          <>
            <h2>The link for joining</h2>
            <p className="hint">Send this to the people you want here. Anyone who has it can make an account, see every list and claim from them, so pass it on privately.</p>
            <CopyBox text={`${await siteAddress()}/join/${invite}`} />
            <ActionForm bare action={replaceInviteAction} submit="Make a new link">
              <p className="hint">Making a new link stops the old one working. People who have already joined aren’t affected.</p>
            </ActionForm>
            {!mailIsConfigured() && <p className="hint">Email isn’t set up here yet, so the link for a forgotten password is written to the server’s log rather than sent.</p>}
          </>
        )}

        <h2>Leaving</h2>
        <form action={signOutAction}>
          <button className="btn">Sign out</button>
        </form>
      </div>
    </main>
  );
}
