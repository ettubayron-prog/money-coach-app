// The offers catalog: discounts checked by hand on the company's own page.
// The app NEVER invents an offer. A suggestion only appears when one of
// your subscriptions matches an entry here (or comes from your own numbers).
//
// To add one: copy an entry, fill it from the official page, set
// verifiedOn to the day you checked. After 90 days it's hidden from
// suggestions and marked "recheck" on the Savings ideas screen.

export type Offer = {
  id: string;
  merchant: string; // shown name
  match: RegExp; // tested against your subscription's merchant and bank text
  offer: string; // what you get
  monthlyPrice: number; // price with the offer, per month
  requirement: string; // who qualifies
  url: string; // official page
  verifiedOn: string; // YYYY-MM-DD
};

export const OFFERS: Offer[] = [
  {
    id: "spotify-student",
    merchant: "Spotify",
    match: /spotify/i,
    offer: "Premium Student, with Hulu (with ads) included",
    monthlyPrice: 6.99,
    requirement:
      "18+, enrolled at a Title IV accredited US college, verified by SheerID. Re-verify every 12 months, up to 4 years. Regular Premium is $12.99/month.",
    url: "https://www.spotify.com/us/student/",
    verifiedOn: "2026-11-14",
  },
];

export const STALE_AFTER_DAYS = 90;

export function isStale(offer: Offer, today: string) {
  return (Date.parse(today) - Date.parse(offer.verifiedOn)) / 86_400_000 > STALE_AFTER_DAYS;
}

// Offers that would cost less than what you pay now.
export function matchOffers(subs: { merchant: string; description: string; perMonth: number }[], today: string) {
  const hits: { offer: Offer; merchant: string; paying: number; yearlySaving: number }[] = [];
  for (const offer of OFFERS) {
    if (isStale(offer, today)) continue;
    for (const s of subs) {
      if (!offer.match.test(s.merchant) && !offer.match.test(s.description)) continue;
      const yearlySaving = Math.round((s.perMonth - offer.monthlyPrice) * 12 * 100) / 100;
      if (yearlySaving > 1) hits.push({ offer, merchant: s.merchant, paying: s.perMonth, yearlySaving });
    }
  }
  return hits.sort((a, b) => b.yearlySaving - a.yearlySaving);
}
