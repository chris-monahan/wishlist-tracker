import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The ordinary tests, run against a real MySQL server: `npm run test:mysql`.
// One file at a time, since they share the one database, and with patience,
// since every query crosses a network.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    env: { TEST_DATABASE: "mysql" },
    globalSetup: ["tests/scratch-setup.ts"],
    fileParallelism: false,
    testTimeout: 900_000,
    hookTimeout: 300_000,
    teardownTimeout: 60_000,
  },
});
