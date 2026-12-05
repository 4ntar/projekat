// ESLint 9 flat config. ESLint 10 is blocked by eslint-plugin-jsx-a11y's peer range (see CLAUDE.md).
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
  {
    ignores: [
      "**/dist/**",
      "**/node_modules/**",
      "**/coverage/**",
      "**/playwright-report/**",
      "**/test-results/**",
      "artifacts/**",
      "apps/api/src/generated/**",
      "apps/api/openapi.json",
      "apps/web/src/lib/cn-tables.ts",
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    rules: {
      // docs/SECURITY.md §6: banned APIs
      "no-restricted-properties": [
        "error",
        { property: "$queryRawUnsafe", message: "Use $queryRaw tagged templates (SECURITY.md §6)." },
        { property: "$executeRawUnsafe", message: "Use $executeRaw tagged templates (SECURITY.md §6)." },
      ],
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
    extends: [reactHooks.configs.flat.recommended, jsxA11y.flatConfigs.recommended],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: "Never render HTML from strings (SECURITY.md §6).",
        },
      ],
    },
  },
  {
    files: ["apps/api/**/*.ts", "packages/**/*.ts", "e2e/**/*.{ts,mjs}", "scripts/**/*.{js,mjs}", "apps/*/scripts/**/*.{js,mjs,ts}", "**/*.config.{ts,js}", "*.cjs"],
    languageOptions: { globals: globals.node },
  },
);
