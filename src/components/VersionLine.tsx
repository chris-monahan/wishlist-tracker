import { BUILD, webAddress } from "@/lib/build";

/**
 * A faint line at the foot of a page saying which version of the app this
 * is. If `SOURCE_URL` is set, it links to where the app's code is kept.
 */
export function VersionLine() {
  const words = [BUILD.name, BUILD.version].filter(Boolean).join(" ") + (BUILD.commit ? ` · ${BUILD.commit}` : "");
  if (!words) return null;
  const source = webAddress(process.env.SOURCE_URL);
  return (
    <footer className="version">
      {source ? (
        <a href={source} target="_blank" rel="noopener noreferrer">
          {words}
        </a>
      ) : (
        words
      )}
    </footer>
  );
}
