import { defineConfig } from "vitest/config";
import path from "node:path";

/**
 * Vitest runs in the plain `node` environment: grader, store, helpers and
 * route-handler logic, plus static-markup checks via react-dom/server. No
 * jsdom or @testing-library is installed.
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
      // "server-only" is a marker package: Next.js's own webpack config
      // resolves it to this same no-op ("react-server" export condition)
      // for real server bundles. Vitest runs in plain Node with no such
      // condition, so without this alias every lib/crf-grading/*.ts import here
      // (all guarded with `import "server-only"`) would throw at import
      // time -- not a mock of any of this plan's business logic, just
      // reproducing the resolution Next.js already performs for this file.
      "server-only": path.resolve(__dirname, "node_modules/server-only/empty.js"),
    },
  },
});
