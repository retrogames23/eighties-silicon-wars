# Technical Status

Reviewed on 2026-12-31. Update this page when an item is done.

## Passing

- All 497 tests, including complete games by automatic players
- Type check (non-strict) and production build
- Translation coverage and the check for new hardcoded German text

## Open

| Item | State |
|---|---|
| Lint | `npm run lint` stops at once: `eslint.config.js` names a rule that no longer exists (`@typescript-eslint/prefer-const`). Without that line it reports about 1,250 errors, most of them untyped values |
| CI | Only translations are checked. Tests, types and build run by hand |
| Lockfiles | The live site is built from `bun.lockb`, where 66 packages point to Lovable's own package server. `package-lock.json` is outdated and `npm ci` fails. Local installs therefore use newer versions than the live site |
| Updates | Vite 5, React 18, Tailwind 3, React Router 6 and i18next 25 are each at least one major version behind. `bun audit` lists known advisories, mostly in build tools |
| Unused code | 46 of 196 source files (about 6,800 of 30,400 lines) are not reachable from the app, among them the old research, market event and sales modules |
| Large files | `GameMechanics.ts` (1,224 lines) and `Index.tsx` (794 lines) carry too many tasks; the modules in `src/lib/game` import each other in circles |
| Types | `strict` is off. Turning it on shows only 12 errors, 8 of them in unused files |
| Bundle | The main script is about 900 kB (260 kB compressed) |
| Translations | About 200 older source lines with hardcoded German remain in `scripts/i18n-german-baseline.json`; the glossary check reports 26 violations. `glossary.de.json` still asks for the formal "Sie", while the game and the style guide use "du" |
