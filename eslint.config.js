import js from "@eslint/js";
import betterTailwind from "eslint-plugin-better-tailwindcss";
import i18next from "eslint-plugin-i18next";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

// domain and planner run in the browser, in a Web Worker and in a Cloudflare
// Worker. They must not depend on any of them.
const portableImports = [
  {
    group: ["react", "react-*", "react/*", "@tanstack/*"],
    message: "domain and planner must not depend on React.",
  },
  {
    group: ["hono", "hono/*", "cloudflare:*", "@cloudflare/*", "wrangler"],
    message: "domain and planner must not depend on Cloudflare or Hono.",
  },
  {
    group: ["@wayline/web", "@wayline/api", "@wayline/ui", "**/apps/**"],
    message: "domain and planner must not depend on apps or UI code.",
  },
];

const browserGlobals = [
  "window",
  "document",
  "navigator",
  "location",
  "history",
  "localStorage",
  "sessionStorage",
  "indexedDB",
  "caches",
  "self",
  "fetch",
].map((name) => ({
  name,
  message: "domain and planner must not use browser or Worker globals.",
}));

// A bracket or parenthesis group in the utility part (after the last variant)
// is an arbitrary value, e.g. p-[13px] or w-(--x). Variants like
// data-[state=on]: stay allowed.
const arbitraryValue = String.raw`(\[[^\]]*\]|\([^)]*\))[^:]*$`;

export default defineConfig(
  globalIgnores([
    "**/dist/",
    "**/.wrangler/",
    "**/.cloudflare/",
    "**/node_modules/",
    "pipeline/",
  ]),
  js.configs.recommended,
  tseslint.configs.strict,
  {
    files: ["**/*.js"],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ["apps/web/**/*.{ts,tsx}", "packages/ui/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat["recommended-latest"]],
  },
  {
    files: ["apps/web/src/**/*.{ts,tsx}", "packages/ui/src/**/*.{ts,tsx}"],
    extends: [i18next.configs["flat/recommended"]],
    rules: {
      "i18next/no-literal-string": [
        "error",
        {
          mode: "jsx-only",
          // Only attributes that people read or hear.
          "jsx-attributes": {
            include: [
              "aria-label",
              "alt",
              "label",
              "message",
              "placeholder",
              "title",
              "value",
            ],
          },
        },
      ],
    },
  },
  {
    files: ["apps/web/src/**/*.{ts,tsx}", "packages/ui/src/**/*.{ts,tsx}"],
    plugins: { "better-tailwindcss": betterTailwind },
    settings: {
      "better-tailwindcss": { entryPoint: "packages/ui/src/tokens.css" },
    },
    rules: {
      "better-tailwindcss/no-unknown-classes": "error",
      "better-tailwindcss/no-conflicting-classes": "error",
      "better-tailwindcss/no-duplicate-classes": "error",
      "better-tailwindcss/no-restricted-classes": [
        "error",
        {
          restrict: [
            {
              pattern: arbitraryValue,
              message: "No arbitrary values. Use a design token.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["apps/web/src/**/*.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "JSXOpeningElement[name.name=/^(button|input|select|textarea)$/]",
          message: "Use a component from @wayline/ui.",
        },
      ],
    },
  },
  {
    files: ["packages/domain/**/*.ts", "packages/planner/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: portableImports }],
      "no-restricted-globals": ["error", ...browserGlobals],
    },
  },
  {
    files: ["apps/web/e2e/*.spec.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@playwright/test",
              importNames: ["test", "expect"],
              message: 'Use "./helpers". Its test fails on browser errors.',
            },
          ],
        },
      ],
    },
  },
  {
    // Tests know their data. A wrong assumption fails the test anyway.
    files: ["**/*.test.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-non-null-assertion": "off",
    },
  },
);
