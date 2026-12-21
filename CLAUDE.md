@AGENTS.md

## Lessons
- Test data, comments and commit messages use invented merchants and amounts: commits get ported to the public repo.
- After every change: `npm run lint && npm run typecheck && npm test`.
- `git push` on `main` deploys to Vercel. Push remote migrations before deploying code that needs them.
- A known brand ("Uber Eats") must match rules exactly: whole-word matching alone still lets "uber" catch it.
- Supabase returns at most 1000 rows per request by default, whatever `.limit()` says: page with `.range()`.
- `npm run demo:seed` and `demo:clear` read `.env.local` (the real database). For local tests run the script with local env vars instead.
