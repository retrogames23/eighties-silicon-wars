# Technical Status

Reviewed on 2026-12-31. Update this page when an item is done.

## Passing

- All tests, including complete games by automatic players
- Type check (non-strict) and production build
- Lint without errors; `--max-warnings` in `package.json` keeps the number of warnings from rising
- CI on every pull request: types, lint, build, all tests, AI daily limit
- Translation coverage and the check for new hardcoded German text

## Open

| Item | State |
|---|---|
| Lint | 169 warnings, 160 of them untyped values (`any`). The `no-unsafe-*` rules follow once `strict` is on |
| Lockfiles | The live site is built from `bun.lockb`, where 66 packages point to Lovable's own package server. Local work and CI use `package-lock.json` with newer versions |
| Updates | Vite 5, React 18, Tailwind 3, React Router 6 and i18next 25 are each at least one major version behind. `bun audit` lists known advisories, mostly in build tools |
| Large files | `GameMechanics.ts` (about 990 lines) and `Index.tsx` (about 725 lines) carry too many tasks; the modules in `src/lib/game` import each other in circles |
| Types | `strict` is off. Turning it on shows only 4 errors |
| Bundle | The main script is about 900 kB (260 kB compressed) |
| Translations | About 100 older source lines with hardcoded German remain in `scripts/i18n-german-baseline.json`; the glossary check reports 26 violations. `glossary.de.json` still asks for the formal "Sie", while the game and the style guide use "du" |
