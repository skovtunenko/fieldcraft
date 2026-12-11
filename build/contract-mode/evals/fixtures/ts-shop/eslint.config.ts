import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import sonarjs from "eslint-plugin-sonarjs";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: ["coverage/", "reports/", ".stryker-tmp/"] },
  // An inline eslint-disable comment does nothing; exceptions go here, by a human.
  {
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: "error",
    },
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  sonarjs.configs.recommended,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Complexity: ../docs/complexity-signals.md
      complexity: ["error", { max: 6 }], // equals the CRAP score at 100 % coverage; Uncle Bob keeps CRAP below 4 to 6
      "sonarjs/cognitive-complexity": ["error", 15], // the signal with the strongest evidence for agent code
      "max-depth": ["error", 3],
      "max-lines-per-function": [
        "error",
        { max: 60, skipBlankLines: true, skipComments: true },
      ],
      "max-params": ["error", 4],

      // One tool per concern. The message tells the agent what to use instead.
      "no-console": "error",
      "@typescript-eslint/consistent-type-assertions": [
        "error",
        { assertionStyle: "never" },
      ],
      "@typescript-eslint/explicit-module-boundary-types": "error",
      "no-restricted-syntax": [
        "error",
        {
          selector: "TSEnumDeclaration",
          message: "Use a union of string literals.",
        },
        {
          selector: "TSNonNullExpression",
          message: "Narrow the type with a check instead of `!`.",
        },
        {
          selector: "ClassDeclaration[superClass=null]",
          message:
            "Use a function and a type. Classes are only for errors (extend AppError).",
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "node:assert",
              message:
                "Use expect from vitest in tests, a domain error in code.",
            },
            { name: "node:test", message: "Write tests with vitest." },
          ],
          patterns: [
            {
              group: ["../*"],
              message: "Import with the #app/ alias: #app/errors.ts.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["eslint.config.ts", "vitest.config.ts"],
    rules: { "@typescript-eslint/explicit-module-boundary-types": "off" },
  },
);
