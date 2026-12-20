// What this copy of the app is, for the line at the foot of a page that says
// so. The name and version come from package.json and the commit from the
// build; next.config.ts gathers them, so none of it is written out by hand.

export const BUILD = {
  name: process.env.APP_NAME ?? "",
  version: process.env.APP_VERSION ?? "",
  /** The first characters of the commit this was built from. Empty if the build could not tell. */
  commit: process.env.APP_COMMIT ?? "",
};

/** A web address as given in a setting, or nothing if it is not one. */
export function webAddress(value: string | undefined): string | null {
  const given = value?.trim();
  if (!given) return null;
  try {
    const url = new URL(given);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}
