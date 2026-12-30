@AGENTS.md

## Lessons
- Test data, comments and commit messages use invented merchants and amounts: commits get ported to the public repo.
- After every change: `npm run lint && npm run typecheck && npm test`.
- `git push` on `main` deploys to Vercel. Push remote migrations before deploying code that needs them.
- A known brand ("Uber Eats") must match rules exactly: whole-word matching alone still lets "uber" catch it.
- Supabase returns at most 1000 rows per request by default, whatever `.limit()` says: page with `.range()`.
- `npm run demo:seed` and `demo:clear` read `.env.local` (the real database). For local tests run the script with local env vars instead.

## Commands
- `npm run lint && npm run typecheck && npm test` after every change.
- `npm run build:demo && npm run test:demo` for the demo.
- `npm run build && npm run test:auth` for the login. It needs the normal build: on a demo build it fails, because the demo is open on purpose.
- `npm run media` retakes screenshots against a local Supabase (`npx supabase start`).

## Rules that never change
- Sample data only. Search a diff for real names, emails, account numbers, tokens and keys before pushing.
- The demo never talks to Supabase, Plaid, Anthropic or Resend, and needs no secrets.
- The real app keeps its login, Row Level Security, encrypted bank tokens and cron secret.
- The app explains numbers. No financial advice, no ranking of financial products.
- Keep the current visual style.

## Where things live
- `lib/` money math (no database), `lib/import/` imports, `lib/ai/` Claude calls.
- `demo/` stand-ins; `demo/aliases.json` says which modules the demo build swaps.
- `lib/offers.ts` student prices, `lib/card-catalog.ts` cards: both hand-checked, with a date.
- `docs/money-math.md` rules, `docs/decisions.md` choices, `docs/setup.md` setup.

## Mistakes made while building the demo
- Import swappable modules as `@/lib/...`. A relative import skips the demo's swap and pulls the real module in.
- Regex `s` flags fail the typecheck here (target is older than ES2018).
- An `sr-only` element inside a sideways scroller needs a `relative` parent, or it widens the page.
- A new table needs: a migration with RLS, `lib/database.types.ts`, `DEFAULTS` in `demo/db.ts` and a case in `tests/rls.test.ts`.
- `supabase/config.toml` names the local project; use another name to avoid sharing a local database with another checkout.


## Two repos
- A product fix is not done until it is in both this repo and the private copy of the app. Demo-only code stays here.
