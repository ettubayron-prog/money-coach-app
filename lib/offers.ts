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
  names: string[]; // the whole merchant name must be one of these, so "Spotify Cafe" never matches
  offer: string; // what you get
  normalPrice: number; // regular price, per month
  monthlyPrice: number; // price with the offer, per month
  requirement: string; // who qualifies
  url: string; // official page
  verifiedOn: string; // YYYY-MM-DD
};

export const OFFERS: Offer[] = [
  {
    id: "spotify-student",
    merchant: "Spotify",
    names: ["spotify"],
    offer: "Premium Student, with Hulu (with ads)",
    normalPrice: 12.99,
    monthlyPrice: 6.99,
    requirement: "Students at an accredited US college or university.",
    url: "https://www.spotify.com/us/student/",
    verifiedOn: "2026-12-29",
  },
  {
    id: "apple-music-student",
    merchant: "Apple Music",
    names: ["apple music"],
    offer: "Student plan, with Apple TV",
    normalPrice: 11.99,
    monthlyPrice: 6.99,
    requirement: "Verified college or university students, for up to 4 years.",
    url: "https://www.apple.com/apple-music/",
    verifiedOn: "2026-12-29",
  },
  {
    id: "disney-hulu-student",
    merchant: "Hulu and Disney+",
    names: ["hulu", "disney+", "disney plus", "disneyplus"],
    offer: "Disney+ and Hulu student bundle, with ads",
    normalPrice: 12.99,
    monthlyPrice: 6.49,
    requirement: "US college or grad students 18+, verified by SheerID.",
    url: "https://www.hulu.com/student",
    verifiedOn: "2026-12-29",
  },
  {
    id: "deezer-student",
    merchant: "Deezer",
    names: ["deezer"],
    offer: "Deezer Student",
    normalPrice: 11.99,
    monthlyPrice: 5.99,
    requirement: "College students aged 18 to 25, verified by UNiDAYS.",
    url: "https://www.deezer.com/us/offers/student",
    verifiedOn: "2026-12-29",
  },
  {
    id: "hbo-max-student",
    merchant: "HBO Max",
    names: ["hbo max", "hbomax"],
    offer: "Basic With Ads at the student price",
    normalPrice: 10.99,
    monthlyPrice: 5.49,
    requirement: "US college students 18+, verified by UNiDAYS. Lasts up to 12 months.",
    url: "https://www.hbomax.com/student",
    verifiedOn: "2026-12-29",
  },
  {
    id: "peacock-student",
    merchant: "Peacock",
    names: ["peacock", "peacock tv", "peacocktv"],
    offer: "Premium at the student price",
    normalPrice: 12.99,
    monthlyPrice: 6.99,
    requirement: "US college students 18+, verified by SheerID. For 12 months, then the regular price.",
    url: "https://www.peacocktv.com/student",
    verifiedOn: "2026-12-29",
  },
  {
    id: "headspace-student",
    merchant: "Headspace",
    names: ["headspace"],
    offer: "Student plan, billed $9.99 a year",
    normalPrice: 5.83,
    monthlyPrice: 0.83,
    requirement: "College students 18+, verified by SheerID. Regular yearly plan: $69.99.",
    url: "https://www.headspace.com/studentplan",
    verifiedOn: "2026-12-29",
  },
];

export const STALE_AFTER_DAYS = 90;

export function isStale(offer: Offer, today: string) {
  return (Date.parse(today) - Date.parse(offer.verifiedOn)) / 86_400_000 > STALE_AFTER_DAYS;
}

// "HULU HULU.COM/BILL" and "Spotify Premium" are the service; "Spotify Cafe" is not.
function serviceName(merchant: string) {
  return merchant
    .toLowerCase()
    .replace(/\s*\S*\.com(\/\S*)?/g, "")
    .replace(/(\s+(premium|subscription|usa|llc|inc|ca|ny))+$/, "")
    .trim();
}

// Offers that would cost less than what you pay now, one line per offer.
export function matchOffers(subs: { merchant: string; perMonth: number }[], today: string, dismissed: string[] = []) {
  const hits: { offer: Offer; merchant: string; paying: number; yearlySaving: number }[] = [];
  for (const offer of OFFERS) {
    if (isStale(offer, today) || dismissed.includes(offer.id)) continue;
    // A bundle can replace two services, so add one charge from each.
    const paid = new Map<string, number>();
    for (const s of subs) {
      const name = serviceName(s.merchant);
      if (offer.names.includes(name)) paid.set(name, Math.max(paid.get(name) ?? 0, s.perMonth));
    }
    const paying = Math.round([...paid.values()].reduce((a, b) => a + b, 0) * 100) / 100;
    const yearlySaving = Math.round((paying - offer.monthlyPrice) * 12 * 100) / 100;
    if (yearlySaving > 1) hits.push({ offer, merchant: offer.merchant, paying, yearlySaving });
  }
  return hits.sort((a, b) => b.yearlySaving - a.yearlySaving);
}
