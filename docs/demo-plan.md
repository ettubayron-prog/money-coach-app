# Demo plan

Goal: a recruiter opens a link and is using Money Coach with sample data in under five seconds, with no login and nothing real behind it.

## Screens and actions

"Read" and "write" name database tables. "Demo" is what the public demo does.

| Screen | Reads | Writes (server action) | Outside calls | Demo |
|---|---|---|---|---|
| Home `/` | categories, transactions, accounts, scheduled_payments, paychecks | none; `syncIfStale` runs when a bank is connected | Plaid | Works. No bank is connected, so no sync |
| Add `/add` | accounts, categories | `addEntry`, `quickEntry`, `setAlwaysAsk`, `saveSplits`, `chooseCategory` | Claude (one line, sorting) | Fixed rules instead of Claude, said on screen |
| Activity `/transactions` | transactions, splits, categories, accounts | edit, delete, `saveSplits`, `chooseCategory` | none | Works |
| Review `/review` | transactions, categories | `chooseCategory`, `acceptAllGuesses`, `sortPending` | Claude | Fixed rules |
| Import `/import` | accounts, imports | `previewRows`, `saveRows`, `undoImport`, `readPdf` | Storage and Claude for PDF | CSV and Excel work, with sample files. PDF is off |
| Calendar `/calendar` | scheduled_payments, accounts, paychecks, transactions | `addPayment`, `markPaid`, `deletePayment` | none | Works |
| Goals `/goals` | savings_goals, history | `addGoal`, `addToGoal`, `deleteGoal`, `whereToFindIt` | Claude (ideas) | Works. Ideas are off |
| Card `/card` | accounts, transactions | none (calculator runs in the browser) | none | Works |
| Credit `/credit` | scores, cards, reminders, settings, spending | `addScore`, `saveTargets`, `addCard`, `deleteCard`, `addReminder`, `reminderDone`, `setGoal`, `setCurrent` | none | Works |
| Categories `/categories`, `/categories/other` | categories, transactions, paychecks | `saveBudgets`, `addCategory`, `setBudget`, `moveMerchant`, `moveOne` | none | Works |
| Accounts `/accounts`, `/new`, `/[id]` | accounts | `saveAccount`, `deleteAccount` | none | Works |
| Paychecks `/paychecks` | paychecks, settings, accounts | `logPaycheck`, `removePaycheck` | none | Works |
| Subscriptions `/subscriptions`, Savings `/savings`, Insights `/insights`, Rules `/rules` | transactions, rules | none | none | Works |
| Bank `/bank` | bank_connections, accounts | `linkToken`, `finishConnect`, `connectTestBank`, `syncNow`, `disconnect` | Plaid, admin database | Explains the feature and says it is off |
| Settings `/settings` | settings, ai_usage | `saveSettings`, `previewAlerts`, `previewWeekly`, `sendTestEmail`, sign out | Claude, Resend | Settings save. Email and sign-out are off |
| Ask `/ask`, Glossary `/glossary`, More `/more` | none | none | none | Work |
| Login `/login`, `/auth/callback` | auth | sign in | Supabase Auth | Redirects to Home |
| `/api/cron/*`, `/api/statements/[id]` | admin database, storage | alerts_sent | Resend, Claude | Refused (no secret, no file) |

## Two ways to build it

**A. A browser-only data layer.** Ship the demo as a single-page app where data lives in the browser. Nothing runs on a server, so it cannot break anything. But the screens are React server components that call server actions. Each would need a second, client-side version, or a custom bundler setup that fakes Next.js. The recruiter would be using a copy, and every new screen would have to be built twice.

**B. The same app as a second deployment, with the outside world swapped at build time.** `DEMO=1` makes the bundler replace the few modules that talk to Supabase, Plaid, Anthropic and Resend. The Supabase client becomes a small in-memory database filled with sample data. Each visitor's changes are a compressed list in their own cookie, replayed on top of the sample data on each request.

| | A. Browser only | B. Build-time swap |
|---|---|---|
| Safety | Nothing on a server | A server with no secrets and no database |
| Real code the recruiter runs | `lib/` math; screens rewritten | Same screens, server actions and `lib/` |
| Upkeep | Two versions of each screen | One small folder, `demo/` |
| Cost | Free | Free (Vercel Hobby) |

## Choice: B

The point of the demo is to show the real app. B runs it, money math included, and the only new code is the stand-ins.

Limits, said plainly:

- A cookie holds about 11 KB of changes. That is plenty for a visit; past it, the app asks you to reset.
- The sample data is rebuilt each day so dates stay relative to today. Changes from an earlier day are dropped.
- With cookies blocked, the app loads and reads fine, and says that changes will not stick.

## How a mistake could expose the real app, and what stops it

| Mistake | What stops it |
|---|---|
| The login check gets an `if (demo)` branch that turns on in production | The real code has no demo branch. The build swaps the whole session module, in the same list that swaps the database. There is no way to get the open door without the fake data |
| `DEMO=1` is set on the real deployment | The build fails if any Supabase, Anthropic, Plaid, Resend or cron secret is present |
| The demo project is given real keys | Same check: the build fails |
| A new screen imports a real client | A test walks every import the demo build can reach and fails on `@supabase/*`, the Anthropic SDK or a network call |
| Demo code tries to reach the network anyway | The demo server replaces `fetch` with one that refuses outside hosts |
| A visitor edits their cookie | It only ever builds their own in-memory sample data. Table names are checked against a list and the size is capped |
