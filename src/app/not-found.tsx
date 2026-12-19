import Link from "next/link";
import { PageHead } from "@/components/SiteStrip";

export default function NotFound() {
  return (
    <main style={{ paddingTop: 58 }}>
      <PageHead title="There’s nothing at this address" />
      <div className="plain">
        <p>The list may have been deleted, or the address may have a letter missing. <Link href="/">Back to the lists</Link></p>
      </div>
    </main>
  );
}
