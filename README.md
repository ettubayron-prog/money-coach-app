# Money Coach

[![CI](https://github.com/ettubayron-prog/money-coach-app/actions/workflows/ci.yml/badge.svg)](https://github.com/ettubayron-prog/money-coach-app/actions/workflows/ci.yml)

**Know what you can spend today.** One number on the home screen: cash, minus what I owe on cards, minus the bills due in the next 14 days, capped by what is left in the month's budget.

<img src="docs/screenshots/home.png" width="300" alt="Home screen: safe to spend this month and budgets">

It is a phone-first budgeting app that imports bank data, sorts spending with Claude and warns me before a bill is due. There is no live demo, because login is restricted to one person. The [30-second demo video](docs/demo.mp4) uses sample data.

## Why I built it

I built it to see where my own money goes and to catch ways to save, like a student discount on a subscription I already pay for. Screenshots and the demo video are generated automatically from sample data on every push.

## Screenshots

Fake data from `npm run demo:seed`. `npm run media` retakes them against a local Supabase; no Claude key is used, so the one-line entry is typed but not sent.

| Home | Quick add | Import |
|---|---|---|
| ![Home: safe to spend and budgets](docs/screenshots/home.png) | ![Quick add: one line read by Claude](docs/screenshots/quick-add.png) | ![Import: statement preview](docs/screenshots/import.png) |

| Credit goals | Calendar | Savings goals |
|---|---|---|
| ![Credit goals](docs/screenshots/credit-goals.png) | ![Calendar](docs/screenshots/calendar.png) | ![Savings goals](docs/screenshots/goals.png) |

[Watch the 30-second demo](docs/demo.mp4): Home, adding a purchase, CSV import preview, credit goals, calendar, savings goals.

## What it does

- **Safe to spend:** cash minus card balance and the bills due in the next 14 days, capped by what is left in the month's budget.
- **One-line entry:** "12 chipotle credit" becomes a categorized transaction.
- **Import:** Chase CSV, any CSV/Excel with a column mapping preview, or a PDF statement read by Claude. Duplicates are skipped and each import can be undone.
- **Bank sync:** read-only transactions and balances through Plaid.
- **Credit and savings goals:** utilization, payoff calculator, rewards math for 22 cards, goal pace checks.
- **Email alerts:** payments due, high utilization before the statement closes, and a Sunday report (Vercel cron + Resend).

## Stack

Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 + shadcn/ui · Supabase (Postgres, Auth, Storage, Row Level Security) · Anthropic API · Plaid · Resend · Vercel (hosting + cron) · Vitest · GitHub Actions

Built with Claude Code as my pair programmer; I designed the features, reviewed the code and tested every screen.

## Architecture

```mermaid
flowchart LR
  Phone[Browser / phone] --> App[Next.js on Vercel]
  App --> DB[(Supabase Postgres<br/>Row Level Security)]
  App --> Plaid[Plaid<br/>bank sync]
  App --> Claude[Claude API<br/>categorize, read PDFs]
  Cron[Vercel cron] --> App
  App --> Resend[Resend<br/>email alerts]
```

Every table has a Row Level Security policy (`user_id = auth.uid()`), so the database enforces who sees what, not only the app code. Plaid tokens live in a table with no browser access and are encrypted with AES-256-GCM. Cron routes answer 401 without the secret.

## Testing

```bash
npm test
```

- Unit tests (Vitest) cover the money math: safe to spend, bills due, card payoff and the card route.
- `tests/rls.test.ts` creates two users and checks that user B cannot read, update, delete or forge user A's rows. It runs only against a local Supabase and refuses any other URL:
  ```bash
  npx supabase start
  eval "$(npx supabase status -o env)"
  RLS_TEST_URL="$API_URL" RLS_TEST_ANON_KEY="$ANON_KEY" RLS_TEST_SERVICE_KEY="$SERVICE_ROLE_KEY" npm test
  ```
- GitHub Actions runs lint, typecheck, build and all tests (including the RLS test) on every push.

## Limitations

- Single user: login is restricted to one email (`ALLOWED_EMAIL`). There is no live demo for that reason.
- Built around US banks (Chase CSV format, Plaid US) and USD.
- Card data (rates, fees, rewards) is hand-checked on a date shown in the app and can go out of date.
- Claude's categories can be wrong. Uncertain ones go to a Review inbox instead of being saved silently.
- It explains your numbers. It is not licensed financial advice.
- Cron times are in UTC and do not follow daylight saving.

## Run it locally

Needs Node.js 24+.

```bash
npm install
cp .env.example .env.local   # then fill it in (see below)
npm run dev                  # http://localhost:3000
```

Useful scripts:

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm test` | Unit tests (RLS test runs only against a local Supabase, see Testing) |
| `npm run typecheck` / `npm run lint` / `npm run build` | Checks CI runs on every push |
| `npm run media` | Rebuilds `docs/screenshots` and `docs/demo.mp4` (needs `npx supabase start`; clears and reseeds the local demo user) |
| `npm run demo:seed` | Adds ~4 months of fake data to try every screen |
| `npm run demo:clear -- --yes` | Deletes all accounts, transactions, paychecks, goals, payments, rules and bank connections. Keeps categories, settings, the AI usage log and the credit goals data you entered yourself (demo score and card are removed). Run it before entering real data |
| `npm run db:types` | Regenerates `lib/database.types.ts` after a database change |

## Environment variables

Every variable lives in `.env.local` (never committed) and, for the live app, in Vercel → Project → Settings → Environment Variables.

| Variable | Where it comes from |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Same page, the **publishable** key (`sb_publishable_…`). Safe in the browser: RLS protects the data |
| `SUPABASE_SERVICE_ROLE_KEY` | Same page, the **secret** key (`sb_secret_…`). Server only: cron jobs and bank tokens |
| `ALLOWED_EMAIL` | The only email that can log in |
| `ANTHROPIC_API_KEY` | console.anthropic.com → API Keys. Set a monthly spend limit there (this app uses cents a month) |
| `ANTHROPIC_MODEL` / `ANTHROPIC_MODEL_FAST` | `claude-sonnet-5-5` (PDFs, goal ideas, weekly note) / `claude-haiku-5-5` (one-line entry, sorting) |
| `RESEND_API_KEY` | resend.com → API Keys ("Sending access") |
| `ALERT_EMAIL_FROM` / `ALERT_EMAIL_TO` | `Money Coach <onboarding@resend.dev>` only delivers to your own Resend account's email; verify a domain in Resend to send from your own address |
| `CRON_SECRET` | Any long random string (`openssl rand -hex 32`). Vercel sends it to the cron routes; anyone without it gets 401 |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` locally, the Vercel URL in production (used in login emails and links) |
| `PLAID_CLIENT_ID` / `PLAID_SECRET` / `PLAID_ENV` | dashboard.plaid.com → Developers → Keys. `sandbox` with the Sandbox secret, `production` with the Production secret |
| `TOKEN_ENCRYPTION_KEY` | 32 random bytes in base64 (`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`). Encrypts bank tokens. Never change it once a bank is connected, and use the same value locally and on Vercel |

## Supabase setup (one time)

1. Create a project. Turn **off** "Automatically expose new tables" (the migrations grant access explicitly).
2. Authentication → Sign In / Providers: turn **off** "Allow new users to sign up".
3. Authentication → Users → **Add user** with your `ALLOWED_EMAIL` (sign-ups are off, so it must exist first).
4. Authentication → Email Templates → Magic Link: include `{{ .Token }}` so the email has a 6-digit code (the link still works too).
5. Authentication → URL Configuration: Site URL = your app URL; Redirect URLs = `http://localhost:3000/auth/callback` and `https://<your-app>.vercel.app/auth/callback`.
6. Apply the database (needs the Supabase CLI logged in):
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push --remote
   npm run db:types
   ```

Migrations (`supabase/migrations/`): tables with RLS "own rows" policies, a private `statements` bucket for PDFs, default categories, credit goals, and bank connections.

Free Supabase projects pause after about a week without use. If login says "fetch failed", open the Supabase dashboard and restore the project. The free email service sends only a few login codes per hour.

## Deploy (Vercel)

1. Push the code to a GitHub repository.
2. vercel.com → Add New → Project → import the repository (framework: Next.js, no other settings).
3. Environment Variables: paste every variable from `.env.local`, with `NEXT_PUBLIC_APP_URL` set to the Vercel URL (you can fix it after the first deploy and redeploy).
4. After the first deploy: add the Vercel URL to Supabase's URL Configuration (step 5 above).
5. Every `git push` to `main` deploys again.

### Scheduled emails (`vercel.json`)

| Route | Schedule (UTC) | New York time |
|---|---|---|
| `/api/cron/payment-alerts` | `0 13 * * *` | 8:00 am in winter (EST), 9:00 am in summer (EDT) |
| `/api/cron/weekly-report` | `0 1 * * 1` | Sunday 8:00 pm in winter, 9:00 pm in summer |

Vercel crons run in UTC and don't follow daylight saving. To keep 8 am / 8 pm in summer, change them to `0 12 * * *` and `0 0 * * 1` in March and back in November. On the free plan a cron can fire any time within its hour. Each alert is recorded in `alerts_sent`, so a late or repeated run never sends it twice. Test without sending: `curl -H "Authorization: Bearer $CRON_SECRET" "https://<app>/api/cron/payment-alerts?dry=1"`.

### Bank sync in production (Plaid)

1. Plaid dashboard: request Production access and complete the app profile (some banks connect through OAuth).
2. Register the redirect URI `https://<your-app>.vercel.app/bank` (needed for OAuth banks on phones).
3. Set `PLAID_SECRET` to the Production secret and `PLAID_ENV=production` in Vercel; redeploy.

## Security

- Only `ALLOWED_EMAIL` can log in (email code, no passwords stored). `proxy.ts` sends logged-out visitors to `/login`.
- Every table has Row Level Security: you only ever read your own rows. `bank_connections` has no access at all from the browser; its tokens are encrypted (AES-256-GCM).
- No full card or account numbers are stored: imports keep only the last 4 digits.
- PDF statements live in a private Storage bucket, opened through 60-second signed links.
- Every Claude call starts with the same safety rules (`lib/ai/claude.ts`): no investment advice, no recommending or ranking financial products, never repeat full card numbers. Each call's tokens and estimated cost are logged in `ai_usage` (Settings shows the monthly total).
- Keys exist only in environment variables.

## Project layout

```
app/(app)/        logged-in screens (one folder per screen; actions.ts = server actions)
app/api/cron/     the two scheduled email jobs
app/login/        email-code login
lib/              logic: budget.ts, card.ts, goals.ts, credit.ts, recurring.ts, schedule.ts (plain math, no database)
lib/import/       CSV/Excel/PDF parsing and the shared import path (commit.ts)
lib/ai/           Claude calls, usage logging and prompts
lib/supabase/     database clients (browser, server, admin)
supabase/         migrations
scripts/          demo data (fake)
samples/          fake sample files: bank CSVs, an Excel sheet and a PDF statement
```
