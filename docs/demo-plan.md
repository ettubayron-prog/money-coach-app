# Plan: a Money Coach demo for recruiters

Status: proposal. Nothing is built.

Where: the public repo `money-coach-app`, a new Vercel project, and the Supabase project `money-coach-demo` (it exists and its tables are empty). The private repo and the `money-coach` project are not touched.

## 1. How a visitor gets in

The visitor gets no session. The demo server signs in as a single demo user (email and password stored only in Vercel), keeps the token in memory and renders the pages. No token or cookie reaches the browser.

- "Try the demo" is a plain link to the demo URL: it opens Home directly.
- Why not give the visitor a session: with a shared token, anyone could change the demo user's password or sign everyone out through the API. RLS does not cover that.
- The only browser code that uses Supabase is the PDF upload. It is turned off in the demo.

## 2. How writes are blocked

Three layers. The database is the one that decides.

1. **Database:** `supabase/demo/readonly.sql`, kept outside `migrations/` and applied only to the demo project. It removes insert, update, delete and truncate from `anon` and `authenticated` on every table, removes `commit_import` and `set_splits`, and drops the Storage upload and delete policies.
2. **Auth on the demo project:** new sign-ups off, anonymous sign-ins off, MFA off. These are dashboard settings, and I will ask before changing them.
3. **App:** in demo mode the proxy rejects everything that is not a GET, and forms are disabled.

Screens that say "Off in the demo": Ask, quick add, import, bank sync, the Settings emails and Sign out.

Vercel holds only the demo URL and anon key, the demo user's email and password, and `DEMO_MODE`. No service role, Plaid, Claude, Resend or cron secret.

## 3. What could be abused

| Risk | Answer |
|---|---|
| Calling the API with the anon key | `anon` has no permissions and there are no new sign-ups |
| The demo password leaks | It cannot write data (layer 1). It could change the password or email through the Auth API, so a trigger on `auth.users` rejects that for this user |
| Very heavy traffic | On the free plans the demo gets paused or throttled. Nothing is charged |
| `DEMO_MODE` turned on in the real app | Demo mode starts only if the URL is the demo project's and no service role key exists. Otherwise it asks for login as usual. Covered by a test |

## 4. Data that moves with the date

A daily GitHub Action (shortly after midnight in New York) wipes and reseeds with `scripts/demo-data.mts`, which already uses dates relative to today. The **demo** service role key lives only as a GitHub secret.

The seed has to be tried on the 1st, 15th and 31st so Home looks right all month.

## 5. Staying awake (free plan)

Supabase pauses a free project after 7 days of low activity. The daily job makes queries every day, which is normally enough, but Supabase does not guarantee it. GitHub also turns off scheduled jobs in public repos after 60 days without activity.

If the project is paused, the visitor sees a static page, "The demo is asleep", with the existing screenshots and video. You resume the project from the dashboard.

Before creating the Vercel project: confirm that the Hobby plan covers this (it is for non-commercial use, and a portfolio qualifies).

## 6. First screen

- A "Sample data" label that stays on every screen.
- One line under the number: "Cash minus card and the next 14 days of bills, capped by the budget."
- "Show the math": opens cash, card, 14-day bills and what is left of the budget. Demo only.

## 7. How I will test it

1. A CI test with local Supabase and `readonly.sql`: with the anon key and as the demo user, try insert, update and delete on every table (read from the schema so none is missed), both functions and a file upload. All must fail and the tables must be unchanged.
2. The same attack against the published demo, including a password change.
3. A POST to the demo's server actions: rejected.
4. Real data: the bundle and the Vercel variables contain neither the ref nor the keys of the real project.
5. A test of the `DEMO_MODE` lock.

## Order

1. `readonly.sql` and its test.
2. Demo mode in the app, with its lock.
3. The label, "Show the math" and the turned-off screens.
4. The daily seed and the "asleep" page.
5. After your "go": Supabase settings, the Vercel project, the link on the portfolio.

## What I need from you to start

- Permission to apply the SQL and the Auth settings on `money-coach-demo`, and to create the demo user.
- You add the secrets in Vercel and GitHub (I do not type keys).
