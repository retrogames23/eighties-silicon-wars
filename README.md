# Computer Tycoon

A turn-based business simulation set in the early home-computer era. Found a hardware company in 1983, design and manufacture machines, hire and grow a team, react to market events, raise capital, and try to end 1992 as the most valuable company in the industry.

Live: https://computertycoon.app

## Game Overview

You play the founder and CEO of a young computer manufacturer. Each quarter you:

- **Design hardware** — pick CPU, RAM, storage, display, sound and case; balance specs against BOM cost and target price.
- **Run the company** — set R&D, marketing and support budgets; hire engineers, researchers, marketers and support staff.
- **Plan production** — units are built and paid at the start of the quarter, within cash, credit, booked capacity and available parts. Too few and customers leave, too many and they sit in the warehouse.
- **Sell into the market** — buyers choose between all devices of all companies, or buy nothing. A better rival product costs you customers, and the other way round.
- **React to the world** — quarterly news, historical market shifts (the 1983 home-computer crash, the wave of PC clones, the rise of graphical interfaces), parts shortages, and AI competitor moves.
- **Finance growth** — take bank loans or sell shares to investors who set yearly goals. A talk with them can move the price slightly.
- **Become the most valuable company** — at the end of 1992 the highest company value wins: cash minus debt, plus the clearance value of your stock, plus five times last year's profit, times the share you still own (`src/lib/game/CompanyValue.ts`). Prices can be changed every quarter.
- **See why** — a forecast with a range before every round, and afterwards an exact breakdown of what changed your sales and which rivals your customers went to.
- **Get advice** — your desk lists what needs deciding, each with a suggestion you can accept or change. In the first year, hints introduce one step at a time. Four advisors answer questions when you ask them (needs a login).

Three difficulty levels change starting capital, credit, crises and how well the rivals plan. They never add hidden multipliers for the player.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS, shadcn/ui
- **Routing:** React Router (HashRouter)
- **i18n:** i18next (German and English; browsers set to any other language start in English)
- **State:** Local React state; a playthrough lives entirely in `gameState`. The running game is kept in the browser after every change (`src/services/LocalGame.ts`), also without an account. Signed-in players additionally get a save game in their account after every turn and five slots of their own
- **Backend (Lovable Cloud / Supabase):**
  - Postgres with Row-Level Security. The game writes only `save_games`; the older per-user tables are read once to import legacy saves
  - Edge Functions: `advisor-chat`, `vc-pitch`, `competitor-turn`, `world-director`, `press-write` (all require a login), `auth-email-hook`, `preview-transactional-email`
  - Text generation through [OpenRouter](https://openrouter.ai); account emails through Lovable. The game stays playable without AI and without a login
- **Audio:** one shared Web Audio player (`src/lib/musicPlayer.ts`) with crossfades and a music switch in the top bar

## Key Systems

### Economy & Sales
All firms sell in one shared market (`src/lib/game/Market.ts`): in each segment, buyers choose between every device they know and buying nothing, based on technology, price, brand and age. Sales use a seeded RNG (`rngSeed`), never `Math.random`, so the same game with the same decisions gives the same result.

`Production.ts`, `Capacity.ts` and `Supply.ts` cover stock, contractor slots, own assembly lines, parts prices, shortages and supply contracts. Player and rivals follow the same rules.

### Forecast & Explanations
`Forecast.ts` plays the real quarter with bad, average and good luck. `SalesAnalysis.ts` splits every change in sales into its causes, and `Chronicle.ts` records the annual reports and the end-of-game review.

### Budgets & Staff
Effective budget throughput scales with the total skill points per role (`BudgetRules.ts`). Spending in an area with no staff is gated; spending above team capacity is capped. The desk suggests concrete people to hire.

### Financing
- **Bank loans:** fixed instalments with interest and a term. The operating credit only prepays production and is repaid in the same quarter.
- **Investors** (`Investors.ts`, `Shareholders.ts`): the game calculates the valuation. The AI talk moves it by at most ±10 % and never decides whether an offer exists. Investors set yearly goals; shares can be bought back.

### Long-Term Play
- **Product families** (`Family.ts`): owners prefer a successor from the same family, but an old family ages.
- **Major projects** (`Projects.ts`): large investments paid in instalments, with an estimate before you commit.

### AI Competitors
Seven rival companies live in the save game with their own cash, products, brand awareness and character (`src/lib/game/CompetitorAI.ts`). Every quarter they settle their books and decide on prices, new models, advertising and layoffs by fixed rules — or go bankrupt (`src/lib/game/RivalTurn.ts`). The `competitor-turn` edge function only retells those decisions as newspaper items; without it the game prints fixed texts.

### Internationalization
- Two locales: `de` and `en`, organized by namespace under `public/locales/`.
- Language priority: URL parameter > LocalStorage > Browser.
- Tooling under `scripts/` for coverage, linting, glossary validation, and pseudo-locale layout testing.
- CI check via `.github/workflows/i18n-check.yml`. Tests, types, build and balance run in `.github/workflows/tests.yml`.

## Project Structure

```
src/
├── components/        UI + game screens (Dashboard, Development, Employees, Reports, …)
├── pages/             Route entry points (Index, Auth, ResetPassword)
├── lib/
│   ├── game/          Core mechanics: Market, Production, RivalTurn, Forecast, CompanyValue, …
│   │   └── turn/      One quarter in eight steps, called in order by GameMechanics.ts
│   ├── i18n.ts        i18next configuration
│   ├── musicPlayer.ts  Music playback
│   └── formatters.ts  Money and number formats
├── services/          StaffService, RivalPressService, LoanService, VcPitchService, …
├── hooks/             Turn (useQuarterTurn), decisions (useCompanyActions), loading, login, forecast, …
├── integrations/      Auto-generated Supabase client and types
└── types/             Shared TypeScript definitions

supabase/functions/    Edge functions (advisor-chat, vc-pitch, competitor-turn, …)
public/locales/        i18n resources (de, en, glossaries)
tests/                 Rules, balance (automatic players), music, formats, i18n
scripts/               i18n tooling, automatic players, music build
audio-quellen/         Original music clips used by scripts/musik-bauen.py
docs/                  Style guide, technical status, historical reports (see docs/README.md)
```

## Quick Start

Requires Node.js 22.12 or newer. The tests also need [Bun](https://bun.sh).

```bash
npm ci
npm run dev            # dev server on http://localhost:8080
npm run build          # production build into dist/
```

The published site is built from `bun.lockb`. `package-lock.json` serves local work and CI. After changing dependencies with npm, recreate `bun.lockb` so that both hold the same versions: in an empty folder with `package.json`, `package-lock.json` and a `bunfig.toml` containing `[install]` and `saveTextLockfile = false`, run `bun install --lockfile-only` and copy the result back.

## Tests

```bash
bun test                                   # everything, takes several minutes
bun test tests/balance/market.test.ts      # a single file
npm run test:rules                         # everything except complete games, under a minute
npm run typecheck                          # type check
npm run lint                               # code check, fails on errors and on new warnings
bun scripts/sim/playBots.ts                # overview of all automatic players
```

`tests/balance/strategies.{easy,normal,hard}.test.ts` play complete games from 1983 to 1992: careless strategies must never win, and at least three sensible ones must be able to on every level. If they fail, fix the game and not the limits.

## i18n Tooling

```bash
node scripts/i18n-coverage.js          # Translation coverage report
node scripts/i18n-lint.js              # Find hardcoded German text (new cases fail)
node scripts/i18n-glossary-validator.js # Glossary consistency (one word per thing in all texts)
node scripts/i18n-pseudo.js            # Generate pseudo-locale for layout testing
```

## Backend

The project runs on **Lovable Cloud** (managed Supabase). Database changes and edge functions are deployed through Lovable; publishing the website does not deploy them.

- `OPENROUTER_API_KEY` — text generation (advisor, investors, news)
- `LOVABLE_API_KEY` — account emails

Every AI function goes through `supabase/functions/_shared/aiAccess.ts`: login, request size and a daily limit per account and purpose (`take_ai_call` in the database: 300 news, 60 advisor, 40 investor calls). Beyond the limit the game continues without AI.

Both keys are server-side secrets and never belong in the repository. The committed `.env` holds only the public project address and the public client key.

## Conventions

- **Routing:** HashRouter only (avoids deep-link 404s on static hosting).
- **React:** `useEffect` for side effects only — never for derived state.
- **TypeScript:** avoid `any` in new code; older code still contains some.
- **Mobile:** No horizontal scrolling; touch targets sized for thumb use.
- **Design system:** Semantic tokens in `index.css` and `tailwind.config.ts`; no raw color classes in components.
- **Refactoring:** Never change game logic or UI design during a refactor pass.

## Development

This project is built and maintained with [Lovable](https://lovable.dev). Changes pushed to GitHub sync back to Lovable automatically; edits in Lovable push to GitHub. Merging to `main` does **not** update the live site; it has to be published in Lovable. Never rewrite published history.

Rules for changing the game are in [AGENTS.md](AGENTS.md).

- **Lovable project:** https://lovable.dev/invite/LN0I260
- **Publish:** Open the project in Lovable → Share → Publish

## License

See [LICENSE](LICENSE).
