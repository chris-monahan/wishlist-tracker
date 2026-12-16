import type { NextConfig } from "next";

const config: NextConfig = {
  // The database drivers are loaded at run time, not bundled.
  serverExternalPackages: ["mysql2", "kysely", "nodemailer"],
  poweredByHeader: false,
  // Next would otherwise append its own sections to AGENTS.md each time the
  // development server starts. That file is the owner's to write.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
