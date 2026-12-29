# Decisions made while building the demo

- Demo = the same Next.js app built with `DEMO=1`, deployed separately. Reason in `demo-plan.md`.
- Visitor changes live in a cookie, not localStorage, because the screens render on the server.
- Sample data resets each day so "today", "payday" and "bill due" stay true.
- Editing a purchase (amount and name) did not exist, so it was added to Activity in the normal app too.
