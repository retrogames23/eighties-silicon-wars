# Technical Status

Reviewed on 2027-01-01. Update this page when an item is done.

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
| Lint | 157 warnings, most of them untyped values (`any`). The `no-unsafe-*` rules can follow once most of these are gone |
| Lockfiles | The live site is built from `bun.lockb`, local work and CI use `package-lock.json`. Both hold the same versions; keep them in step (see README) |
| Updates | Tailwind 3 and tailwind-merge 2 are one major version behind; Tailwind 4 changes the configuration and many class names and needs its own step. TypeScript stays at 6 until typescript-eslint supports 7 |
| Large files | `RivalTurn.ts` (about 520 lines) and `Market.ts` (about 440 lines) are the largest left |
| Types | `noUnusedLocals` and `noImplicitReturns` are off; unused code is reported by lint |
| Bundle | The scripts loaded at the start add up to about 1.2 MB (360 kB compressed) |
| Translations | About 80 older source lines with hardcoded German remain in `scripts/i18n-german-baseline.json`; the glossary check reports 26 violations. `glossary.de.json` still asks for the formal "Sie", while the game and the style guide use "du" |
| Workshop on phones | The design screen is still more than three screens long on a phone and has its own look; it has not been reworked like the other screens |
