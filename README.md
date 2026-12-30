# Money Coach

[![CI](https://github.com/ettubayron-prog/money-coach-app/actions/workflows/ci.yml/badge.svg)](https://github.com/ettubayron-prog/money-coach-app/actions/workflows/ci.yml)

**Know what you can spend today.** A phone-first budgeting app with one number on the home screen: cash, minus what I owe on cards, minus the bills due in the next 14 days, capped by what is left in the month's budget.

**The problem:** my bank shows a balance, which says nothing about the bills coming next week. I also wanted to catch ways to save, like a student price on a subscription I already pay for.

**The result:** that number, email reminders before a bill is due, and student prices checked on each company's page.

**The hardest part:** a public demo that runs the real app and the real money math with no database, bank or AI behind it, in a way that cannot reach my real data. The build swaps those modules for local stand-ins, and a test fails if demo code can import a real one. [How it works](docs/demo-plan.md).

**Try it:** the demo is built but not published yet. It needs no accounts or keys:

```bash
npm install && npm run build:demo && DEMO=1 npm start
```

<img src="docs/screenshots/home.png" width="300" alt="Home screen: safe to spend this month and budgets">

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
- **Student prices:** subscriptions you already pay for, compared with a short list of student discounts. "Not for me" hides one.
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

- Unit tests (Vitest) cover the money math. The rules, each with an example worked by hand, are in [docs/money-math.md](docs/money-math.md).
- `npm run build:demo && npm run test:demo` drives the demo in a real browser with every outside request blocked.
- `npm run build && npm run test:auth` (the real build, not the demo one) checks that no page or API route of the real app opens without a login.
- `tests/rls.test.ts` creates two users and checks that user B cannot read, update, delete or forge user A's rows. It runs only against a local Supabase and refuses any other URL:
  ```bash
  npx supabase start
  eval "$(npx supabase status -o env)"
  RLS_TEST_URL="$API_URL" RLS_TEST_ANON_KEY="$ANON_KEY" RLS_TEST_SERVICE_KEY="$SERVICE_ROLE_KEY" npm test
  ```
- GitHub Actions runs all of these, including the RLS test, on every push.

## Limitations

- Single user: login is restricted to one email (`ALLOWED_EMAIL`). Visitors use the demo, which has sample data only.
- In the demo, one-line entry and sorting use fixed rules instead of Claude, and bank sync and PDF import are off.
- A bill due on the 31st that you mark paid in January stays on the 28th afterwards.
- Built around US banks (Chase CSV format, Plaid US) and USD.
- Card data (rates, fees, rewards) is hand-checked on a date shown in the app and can go out of date.
- Claude's categories can be wrong. Uncertain ones go to a Review inbox instead of being saved silently.
- It explains your numbers. It is not licensed financial advice.

## Run it with your own data

[docs/setup.md](docs/setup.md) covers local setup, environment variables, Supabase, Vercel, the scheduled emails and bank sync.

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
demo/             stand-ins the demo build swaps in (DEMO=1)
scripts/          sample data and screenshots
samples/          fake sample files: bank CSVs, an Excel sheet and a PDF statement
```
