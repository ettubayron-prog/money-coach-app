# Setup

Running Money Coach with your own data. The public demo needs none of this.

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

   Apply new migrations before you deploy code that needs them.

Migrations (`supabase/migrations/`): tables with RLS "own rows" policies, a private `statements` bucket for PDFs, default categories, credit goals, and bank connections and dismissed offers.

Free Supabase projects pause after about a week without use. If login says "fetch failed", open the Supabase dashboard and restore the project. The free email service sends only a few login codes per hour.

## Deploy (Vercel)

1. Push the code to a GitHub repository.
2. vercel.com → Add New → Project → import the repository (framework: Next.js, no other settings).
3. Environment Variables: paste every variable from `.env.local`, with `NEXT_PUBLIC_APP_URL` set to the Vercel URL (you can fix it after the first deploy and redeploy).
4. After the first deploy: add the Vercel URL to Supabase's URL Configuration (step 5 above).
5. Every `git push` to `main` deploys again.

### Scheduled emails (`vercel.json`)

| Route | Schedules (UTC) | New York time |
|---|---|---|
| `/api/cron/payment-alerts` | `0 12 * * *` and `0 13 * * *` | 8 am every day |
| `/api/cron/weekly-report` | `0 0 * * 1` and `0 1 * * 1` | Sunday 8 pm |

Vercel crons run in UTC, so each email has two schedules and the route only acts when it is 8 am (or 8 pm) in New York. Nothing needs editing when the clocks change. On the free plan a cron can fire any time within its hour. Each alert is recorded in `alerts_sent`, so a late or repeated run never sends it twice. Test without sending: `curl -H "Authorization: Bearer $CRON_SECRET" "https://<app>/api/cron/payment-alerts?dry=1"`.

### Bank sync in production (Plaid)

1. Plaid dashboard: request Production access and complete the app profile (some banks connect through OAuth).
2. Register the redirect URI `https://<your-app>.vercel.app/bank` (needed for OAuth banks on phones).
3. Set `PLAID_SECRET` to the Production secret and `PLAID_ENV=production` in Vercel; redeploy.
