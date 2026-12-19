import Link from "next/link";
import { Slip } from "@/components/Slip";
import { currentUser } from "@/server/session";

export default async function NotFound() {
  return (
    <Slip user={await currentUser()} title="There’s nothing at this address">
      <div className="plain">
        <p>
          The list may have been deleted, or the address may have a letter missing. <Link href="/">Back to the lists</Link>
        </p>
      </div>
    </Slip>
  );
}
