import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";

export default tseslint.config(
  { ignores: ["dist", "coverage", "*.config.*"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended, prettier],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-hooks/exhaustive-deps": "warn",
      // Eingabefelder übernehmen einen neuen Spielwert per Effekt; das ist hier gewollt.
      "react-hooks/set-state-in-effect": "warn",
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none", ignoreRestSiblings: true },
      ],
      "@typescript-eslint/no-explicit-any": "warn",
      "no-console": ["warn", { allow: ["warn", "error", "info"] }],
    },
  },
  {
    // Regeln mit Typwissen. Die no-unsafe-Regeln fehlen noch: Sie melden viele Stellen,
    // die fast alle auf dieselben any-Typen zurückgehen.
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      parserOptions: {
        project: ["./tsconfig.app.json"],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
      "@typescript-eslint/await-thenable": "error",
    },
  },
  {
    // Serverfunktionen und Skripte melden ihren Verlauf über die Konsole.
    files: ["supabase/functions/**", "scripts/**", "tests/**"],
    rules: { "no-console": "off", "react-refresh/only-export-components": "off" },
  },
  {
    // Sim-Pfad: keine Math.random — nutze quarterRng/mulberry32 aus src/lib/game/rng.ts.
    // Determinismus-Pflicht für die Sales-/Profit-Pipeline (SOT: EconomyModel).
    // Hart erzwungen nur für die Kerndateien; restlicher Code soll schrittweise migrieren (TODO).
    files: [
      "src/components/EconomyModel.ts",
      "src/lib/game/ParadigmEvents.ts",
      "src/lib/game/WorldDirector.ts",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.object.name='Math'][callee.property.name='random']",
          message: "No Math.random in the sim path. Use quarterRng(userId, year, quarter, salt) from @/lib/game/rng for determinism.",
        },
      ],
    },
  },
);
