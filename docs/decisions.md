# Decisions made while building the demo

- Demo = the same Next.js app built with `DEMO=1`, deployed separately. Reason in `demo-plan.md`.
- Visitor changes live in a cookie, not localStorage, because the screens render on the server.
- Sample data resets each day so "today", "payday" and "bill due" stay true.
- Editing a purchase (amount and name) did not exist, so it was added to Activity in the normal app too.
- Email sending moved to lib/email-send.ts so the demo can swap it. One test mock now points there; its checks are unchanged.
- Paydays in the sample data land on the latest Friday, so "payday around Friday" reads true.
- The demo's screens keep the app's own loading, empty and error states; only a 404 page was missing and was added.
- Student prices: seven entries read on 2026-12-29 (Spotify, Apple Music, Disney+/Hulu, Deezer, HBO Max, Peacock, Headspace). Amazon Prime, Tidal, NYT, YouTube Premium, Paramount+, SiriusXM and WSJ were left out because the student and regular price could not both be read on the company's page.
- A service is matched by its whole merchant name, so a store with a similar name is never matched. Apple charges show as "Apple", so Apple Music is only matched when the name says so.
- "Not for me" is saved in a new table, `dismissed_offers`, with Row Level Security. Until the migration is applied, nothing is hidden and the screen still works.
- The demo's Spotify charge is now the regular $12.99, so the student price has something to show.
- Cards: all 22 issuer pages were read on 2026-12-29 (the Amex ones in a real browser). Three texts changed: the Gold dining credit also names Buffalo Wild Wings; Freedom Rise is reviewed for an upgrade each year, not after 12 months; the Discover student page does not state an age of 18.
