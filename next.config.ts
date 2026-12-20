import { execSync } from "node:child_process";
import type { NextConfig } from "next";
import pkg from "./package.json";

/**
 * The commit this is being built from, cut short. Vercel says which when a
 * project lets it; anywhere else, and on Vercel without that, git is asked.
 * Empty if neither can tell.
 */
function commit(): string {
  const told = process.env.VERCEL_GIT_COMMIT_SHA?.trim();
  if (told) return told.slice(0, 7);
  try {
    return execSync("git rev-parse --short=7 HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "";
  }
}

const config: NextConfig = {
  // What this copy of the app is, fixed when it is built. Shown at the foot of some pages.
  env: { APP_NAME: pkg.name, APP_VERSION: pkg.version, APP_COMMIT: commit() },
  // The database drivers are loaded at run time, not bundled.
  serverExternalPackages: ["mysql2", "kysely", "nodemailer"],
  // The PDF's font files are read from disk at run time, so a deployment has
  // to be told to bring them along.
  outputFileTracingIncludes: { "/lists/[slug]/pdf": ["./src/server/pdf/fonts/*.woff"] },
  poweredByHeader: false,
  // Next would otherwise append its own sections to AGENTS.md each time the
  // development server starts. That file is the owner's to write.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
