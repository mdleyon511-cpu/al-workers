import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  ...nextVitals,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts"
  ]),
  {
    rules: {
      // Keep this React compiler guidance visible without blocking this app's established effect-driven data flows.
      "react-hooks/set-state-in-effect": "warn"
    }
  }
]);
