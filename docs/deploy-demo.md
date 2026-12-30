# Publishing the demo on Vercel

The demo is a second Vercel project built from the same repository, on the free Hobby plan. Do this after the `live-demo` pull request is merged.

1. Open vercel.com, sign in, then **Add New…** → **Project**.
2. Next to `money-coach-app`, click **Import**. If the repository already has a project, Vercel still lets you import it again.
3. **Project Name:** `money-coach-demo`. Framework stays **Next.js**.
4. Open **Environment Variables** and add only this one: name `DEMO`, value `1`. Do not paste anything from `.env.local`. The build stops on purpose if it sees a real key.
5. Click **Deploy**.
6. Open the URL Vercel shows. You should see "Demo with sample data" at the top and Home with no login.
7. Check **Settings** → **Deployment Protection**: the production URL must open in a private window without asking for a Vercel login.

## The scheduled emails

`vercel.json` also gives the demo project the four cron jobs. In the demo they have no secret, so they do nothing. To hide them, open the project's **Settings** → **Cron Jobs** and click **Disable**.

## After it is live

- In `README.md`, replace the "**Try it:**" paragraph and its command with `**Try it:** <your URL>`.
- On the portfolio, change "View repo" to link to the URL.
