// Cards you can pick as a goal, in alphabetical order (no ranking). Details come from the issuer's own pages,
// checked on `verifiedOn`. Rewards are in points, valued at POINT_CENT cents
// each (Amex Membership Rewards points are worth about 1 cent when you pay with
// them; that's an assumption, not a promise). Nothing here is advice: it's your
// own spending run through the card's published rules.

export type Kind = "dining" | "groceries" | "other";

export type Stage = 1 | 2 | 3 | 4;

export type CatalogCard = {
  id: string;
  name: string;
  annualFee: number;
  issuer: string;
  unit: "x" | "%"; // points multiple or cash back percent
  stage: Stage; // our own grouping by annual fee and what the issuer says, not a bank rule
  colors: [string, string]; // for our drawing of the card; not the issuer's artwork
  earn: { kind: Kind; label: string; multiple: number; capPerYear?: number }[];
  baseMultiple: number; // points per dollar on everything else
  credits: { label: string; value: number; match?: RegExp; note?: string }[]; // match = merchant names that would use it
  benefits: string[];
  needs: string; // what the issuer asks for, in plain words
  url: string;
  verifiedOn: string;
  extra?: string;
};

export const POINT_CENT = 1;

const CARDS: CatalogCard[] = [
  {
    id: "amex-gold",
    name: "American Express Gold Card",
    issuer: "Amex",
    unit: "x",
    stage: 3,
    colors: ["#d9b45b", "#8a6a22"],
    annualFee: 325,
    earn: [
      { kind: "dining", label: "Restaurants, including US takeout and delivery", multiple: 4, capPerYear: 50000 },
      { kind: "groceries", label: "US supermarkets (not superstores or warehouse clubs)", multiple: 4, capPerYear: 25000 },
    ],
    baseMultiple: 1,
    credits: [
      { label: "Uber Cash ($10 a month)", value: 120, match: /\buber\b/i },
      { label: "Dunkin' ($7 a month)", value: 84, match: /dunkin/i },
      { label: "Dining credit: Grubhub, Five Guys, Cheesecake Factory, Wonder", value: 120, match: /grubhub|five guys|cheesecake|wonder|buffalo wild/i },
      { label: "Resy ($50 every 6 months)", value: 100, match: /resy/i },
      { label: "Hotel Collection credit (2-night prepaid stay)", value: 100 },
    ],
    benefits: ["Hertz Five Star status", "Up to 5 free Additional Cards", "Some credits need you to enroll first"],
    needs: "Amex looks at your whole credit file. Gold is a card for people with an established, good credit history.",
    url: "https://www.americanexpress.com/en-us/credit-cards/credit-intel/gold-card-annual-fee/",
    verifiedOn: "2026-12-02",
  },
  {
    id: "amex-platinum",
    name: "American Express Platinum Card",
    issuer: "Amex",
    unit: "x",
    stage: 4,
    colors: ["#d7dbe0", "#7d858f"],
    annualFee: 895,
    earn: [],
    baseMultiple: 1,
    credits: [
      { label: "Digital entertainment ($25 a month)", value: 300, match: /netflix|spotify|hulu|disney|peacock|youtube|audible|paramount|new york times|wall street journal/i },
      { label: "Uber One + Uber Cash", value: 320, match: /\buber\b/i },
      { label: "Resy ($100 a quarter)", value: 400, match: /resy/i },
      { label: "Hotel credit (prepaid Fine Hotels + Resorts / Hotel Collection)", value: 600 },
      { label: "Airline fee credit (one chosen airline)", value: 200 },
      { label: "CLEAR+", value: 219 },
      { label: "Lululemon", value: 300, match: /lululemon/i },
      { label: "Equinox", value: 300, match: /equinox/i },
    ],
    benefits: ["Airport lounge access", "Credits need enrollment and use of the specific partner", "Each Additional Card costs $195"],
    needs: "Amex's top personal card. It expects an established, strong credit history and a lot of spending on travel.",
    url: "https://www.americanexpress.com/en-us/credit-cards/credit-intel/platinum-fee/",
    verifiedOn: "2026-12-02",
    extra: "Bonus points on flights and hotels are not counted here, only 1 point per dollar.",
  },
  {
    id: "chase-freedom-rise",
    name: "Chase Freedom Rise",
    issuer: "Chase",
    unit: "%",
    stage: 1,
    colors: ["#3b82c4", "#16406b"],
    annualFee: 0,
    earn: [
    ],
    baseMultiple: 1.5,
    credits: [],
    benefits: ["$25 credit for turning on autopay in the first 3 months", "Credit line review as soon as 6 months", "Upgrade review toward Freedom Unlimited after 12 months"],
    needs: "Chase says it's best for people new to credit and students. Having $250 in Chase checking can help, but guarantees nothing.",
    url: "https://creditcards.chase.com/cash-back-credit-cards/freedom/rise",
    verifiedOn: "2026-12-13",
    extra: "Same 1.5% on every purchase.",
  },
  {
    id: "chase-freedom-unlimited",
    name: "Chase Freedom Unlimited",
    issuer: "Chase",
    unit: "%",
    stage: 2,
    colors: ["#2563a8", "#0b2545"],
    annualFee: 0,
    earn: [
      { kind: "dining", label: "Restaurants, takeout and eligible delivery", multiple: 3 },
    ],
    baseMultiple: 1.5,
    credits: [],
    benefits: ["$200 bonus after $500 in 3 months", "0% intro APR for 15 months, then variable"],
    needs: "Chase's page doesn't say what credit history it asks for.",
    url: "https://creditcards.chase.com/cash-back-credit-cards/freedom/unlimited",
    verifiedOn: "2026-12-13",
    extra: "Not counted: 3% at drugstores and 5% on Chase Travel.",
  },
  {
    id: "chase-freedom-flex",
    name: "Chase Freedom Flex",
    issuer: "Chase",
    unit: "%",
    stage: 2,
    colors: ["#4a6fb5", "#1d2f5e"],
    annualFee: 0,
    earn: [
      { kind: "dining", label: "Restaurants, takeout and eligible delivery", multiple: 3 },
    ],
    baseMultiple: 1,
    credits: [],
    benefits: ["$200 bonus after $500 in 3 months", "No foreign transaction fees", "0% intro APR for 15 months, then variable"],
    needs: "Chase's page doesn't say what credit history it asks for.",
    url: "https://creditcards.chase.com/cash-back-credit-cards/freedom/flex",
    verifiedOn: "2026-12-13",
    extra: "Not counted: 5% on categories that change every quarter (up to $1,500, you have to activate).",
  },
  {
    id: "discover-it-student",
    name: "Discover it Student Cash Back",
    issuer: "Discover",
    unit: "%",
    stage: 1,
    colors: ["#f08a3c", "#9a4310"],
    annualFee: 0,
    earn: [
    ],
    baseMultiple: 1,
    credits: [],
    benefits: ["Discover matches all cash back from your first year", "$100 credit after $300 in 3 months (limited time)", "0% intro APR for 6 months, then variable"],
    needs: "For students 18+. No credit score needed to apply; income rules apply and you typically show proof of enrollment.",
    url: "https://www.discover.com/credit-cards/student-credit-card/it-card/",
    verifiedOn: "2026-12-13",
    extra: "Not counted: 5% on categories that change every quarter, and the first-year match.",
  },
  {
    id: "capital-one-savor-student",
    name: "Capital One Savor Student Rewards",
    issuer: "Capital One",
    unit: "%",
    stage: 1,
    colors: ["#8a4b6e", "#3c1c30"],
    annualFee: 0,
    earn: [
      { kind: "dining", label: "Dining", multiple: 3 },
      { kind: "groceries", label: "Grocery stores (not Walmart or Target)", multiple: 3 },
    ],
    baseMultiple: 1,
    credits: [],
    benefits: ["$100 bonus after $300 in 3 months (limited time)", "No foreign transaction fees"],
    needs: "For students enrolled, or admitted and enrolling within 3 months. No credit score needed to apply.",
    url: "https://www.capitalone.com/credit-cards/savor-student/",
    verifiedOn: "2026-12-13",
    extra: "Not counted: 3% on entertainment and streaming.",
  },
  {
    id: "capital-one-platinum",
    name: "Capital One Platinum",
    issuer: "Capital One",
    unit: "%",
    stage: 1,
    colors: ["#8b97a8", "#3d4756"],
    annualFee: 0,
    earn: [
    ],
    baseMultiple: 0,
    credits: [],
    benefits: ["Credit line review in as little as 6 months", "No foreign transaction fees"],
    needs: "Capital One labels it for fair credit. No credit score needed to apply.",
    url: "https://www.capitalone.com/credit-cards/platinum/",
    verifiedOn: "2026-12-13",
    extra: "The page lists no rewards: it's for building credit.",
  },
  {
    id: "capital-one-quicksilver-student",
    name: "Capital One Quicksilver Student Rewards",
    issuer: "Capital One",
    unit: "%",
    stage: 1,
    colors: ["#7c8da0", "#2b3a4d"],
    annualFee: 0,
    earn: [
    ],
    baseMultiple: 1.5,
    credits: [],
    benefits: ["$100 bonus after $300 in 3 months (limited time)", "No foreign transaction fees"],
    needs: "For students enrolled, or admitted and enrolling within 3 months. No credit score needed to apply.",
    url: "https://www.capitalone.com/credit-cards/quicksilver-student/",
    verifiedOn: "2026-12-13",
    extra: "Same 1.5% on every purchase.",
  },
  {
    id: "capital-one-quicksilver",
    name: "Capital One Quicksilver",
    issuer: "Capital One",
    unit: "%",
    stage: 2,
    colors: ["#aab4c0", "#4a5566"],
    annualFee: 0,
    earn: [
    ],
    baseMultiple: 1.5,
    credits: [],
    benefits: ["$200 bonus after $500 in 3 months", "0% intro APR for 15 months, then variable"],
    needs: "Capital One's page doesn't say what credit it asks for.",
    url: "https://www.capitalone.com/credit-cards/quicksilver/",
    verifiedOn: "2026-12-13",
    extra: "Same 1.5% on every purchase.",
  },
  {
    id: "capital-one-savor",
    name: "Capital One Savor",
    issuer: "Capital One",
    unit: "%",
    stage: 2,
    colors: ["#b0586f", "#4a1e33"],
    annualFee: 0,
    earn: [
      { kind: "dining", label: "Dining", multiple: 3 },
      { kind: "groceries", label: "Grocery stores (not Walmart or Target)", multiple: 3 },
    ],
    baseMultiple: 1,
    credits: [],
    benefits: ["$200 bonus after $500 in 3 months", "0% intro APR for 12 months, then variable"],
    needs: "Capital One's page doesn't say what credit it asks for.",
    url: "https://www.capitalone.com/credit-cards/savor/",
    verifiedOn: "2026-12-13",
    extra: "Not counted: 3% on entertainment and streaming.",
  },
  {
    id: "discover-it",
    name: "Discover it Cash Back",
    issuer: "Discover",
    unit: "%",
    stage: 2,
    colors: ["#e87722", "#5a2a0a"],
    annualFee: 0,
    earn: [
    ],
    baseMultiple: 1,
    credits: [],
    benefits: ["Discover matches all cash back from your first year", "$200 credit after $500 in 3 months", "0% intro APR for 15 months, then variable"],
    needs: "Discover's page doesn't say what credit it asks for.",
    url: "https://www.discover.com/credit-cards/cash-back/it-cash-back/",
    verifiedOn: "2026-12-13",
    extra: "Not counted: 5% on places that change every quarter, and the first-year match.",
  },
  {
    id: "citi-double-cash",
    name: "Citi Double Cash",
    issuer: "Citi",
    unit: "%",
    stage: 2,
    colors: ["#1f8ea8", "#0a3a52"],
    annualFee: 0,
    earn: [
    ],
    baseMultiple: 2,
    credits: [],
    benefits: ["2% total: 1% when you buy, 1% when you pay"],
    needs: "Citi's page doesn't say what credit it asks for.",
    url: "https://www.citi.com/credit-cards/citi-double-cash-credit-card",
    verifiedOn: "2026-12-13",
    extra: "Same 2% on every purchase.",
  },
  {
    id: "capital-one-venture",
    name: "Capital One Venture Rewards",
    issuer: "Capital One",
    unit: "x",
    stage: 3,
    colors: ["#2f4a6d", "#0c1b30"],
    annualFee: 95,
    earn: [
    ],
    baseMultiple: 2,
    credits: [],
    benefits: ["75,000 miles after $4,000 in 3 months", "Up to $120 for Global Entry or TSA PreCheck"],
    needs: "Capital One's page doesn't say what credit it asks for.",
    url: "https://www.capitalone.com/credit-cards/venture/",
    verifiedOn: "2026-12-13",
    extra: "Miles counted at 1 cent each, an assumption.",
  },
];

export const CATALOG = [...CARDS].sort((a, b) => a.name.localeCompare(b.name));

export type Fit = {
  pointsValue: number;
  usable: { label: string; value: number }[]; // credits you'd really use at your current spending
  unused: { label: string; value: number }[]; // credits you would have to change habits to use
  creditsValue: number;
  net: number;
  verdict: "good" | "maybe" | "no";
};

const round2 = (n: number) => Math.round(n * 100) / 100;

// spendByKind and merchantYearly are yearly dollars (your average month × 12).
export function cardFit(card: CatalogCard, spendByKind: Record<Kind, number>, merchantYearly: Map<string, number>): Fit {
  let points = 0;
  let covered = 0;
  for (const e of card.earn) {
    const spend = Math.min(spendByKind[e.kind], e.capPerYear ?? Infinity);
    points += spend * e.multiple;
    covered += spend;
  }
  const rest = Math.max(0, spendByKind.dining + spendByKind.groceries + spendByKind.other - covered);
  points += rest * card.baseMultiple;
  const pointsValue = round2((points * POINT_CENT) / 100);

  const usable: Fit["usable"] = [];
  const unused: Fit["unused"] = [];
  for (const c of card.credits) {
    const spent = c.match ? [...merchantYearly].filter(([m]) => c.match!.test(m)).reduce((s, [, v]) => s + v, 0) : 0;
    const value = round2(Math.min(c.value, spent));
    if (value > 0) usable.push({ label: c.label, value });
    else unused.push({ label: c.label, value: c.value });
  }
  const creditsValue = round2(usable.reduce((s, x) => s + x.value, 0));
  const net = round2(pointsValue + creditsValue - card.annualFee);
  return { pointsValue, usable, unused, creditsValue, net, verdict: net >= 50 ? "good" : net > -100 ? "maybe" : "no" };
}

// The math behind "best for your spending": cards from minStage to maxStage, highest
// yearly net first (ties: lower fee, then name). Cards that lose money are left out.
export function bestForSpending(spendByKind: Record<Kind, number>, merchantYearly: Map<string, number>, maxStage: Stage, minStage: Stage = 1) {
  return CATALOG.filter((c) => c.stage >= minStage && c.stage <= maxStage)
    .map((card) => ({ card, fit: cardFit(card, spendByKind, merchantYearly) }))
    .filter((x) => x.fit.net > 0)
    .sort((a, b) => b.fit.net - a.fit.net || a.card.annualFee - b.card.annualFee || a.card.name.localeCompare(b.card.name));
}

// Where the money comes from, in plain words.
export function whyIt(card: CatalogCard, spendByKind: Record<Kind, number>): string {
  const unit = card.unit === "%" ? "%" : "x";
  const spent = { dining: "a year you spend eating out", groceries: "a year you spend on groceries", other: "a year you spend on other things" };
  const parts = card.earn.filter((e) => spendByKind[e.kind] > 0).map((e) => `${e.multiple}${unit} on the $${Math.round(spendByKind[e.kind])} ${spent[e.kind]}`);
  if (card.baseMultiple > 0) parts.push(`${card.baseMultiple}${unit} on ${parts.length ? "the rest" : "everything you buy"}`);
  return parts.join(", ");
}
