import type { NextConfig } from "next";

const config: NextConfig = {
  // The database drivers are loaded at run time, not bundled.
  serverExternalPackages: ["mysql2", "kysely", "nodemailer"],
  poweredByHeader: false,
};

export default config;
