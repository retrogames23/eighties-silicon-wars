# Technical Status

Reviewed on 2026-12-31. Update this page when an item is done.

## Passing

- All tests, including complete games by automatic players
- Strict type check and production build
- `npm audit` and `bun audit` without known advisories
- Lint without errors; `--max-warnings` in `package.json` keeps the number of warnings from rising
- CI on every pull request: types, lint, build, all tests, AI daily limit
- Translation coverage and the check for new hardcoded German text

## Open

| Item | State |
|---|---|
| Lint | 176 warnings, 159 of them untyped values (`any`). The `no-unsafe-*` rules can follow once most of these are gone |
| Lockfiles | The live site is built from `bun.lockb`, local work and CI use `package-lock.json`. Both hold the same versions; keep them in step (see README) |
| Updates | Tailwind 3 and tailwind-merge 2 are one major version behind; Tailwind 4 changes the configuration and many class names and needs its own step. TypeScript stays at 6 until typescript-eslint supports 7 |
| Large files | `GameMechanics.ts` (about 990 lines) and `Index.tsx` (about 725 lines) carry too many tasks; the modules in `src/lib/game` import each other in circles |
| Types | `noUnusedLocals` and `noImplicitReturns` are off; unused code is reported by lint |
| Bundle | The main script is about 900 kB (260 kB compressed) |
| Translations | About 80 older source lines with hardcoded German remain in `scripts/i18n-german-baseline.json`; the glossary check reports 26 violations. `glossary.de.json` still asks for the formal "Sie", while the game and the style guide use "du" |
