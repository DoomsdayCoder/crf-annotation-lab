import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Non-source directories: reference material, tooling config, runtime output.
    "extra_data/**",
    ".claude/**",
    ".agents/**",
    "storage/**",
    "logs/**",
    // Verbatim ports of the external aCRF annotation trainer (extra_data/crf-system/):
    // tested by their own ported fixtures rather than linted.
    "lib/crf-grading/grader/**",
    "lib/crf-trainer/**",
    "tests/fixtures/crf-grader.fixtures.js",
  ]),
]);

export default eslintConfig;
