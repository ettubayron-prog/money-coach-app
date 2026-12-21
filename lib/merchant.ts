// Turns a raw bank description into a short, consistent merchant name.
// "SQ *JOE'S COFFEE 4421 NEW YORK NY" → "Joe's Coffee"
// "CHIPOTLE 1234"                     → "Chipotle"
// (Phase d's AI categorization can still see the original description.)

// Well-known merchants whose bank descriptions vary a lot.
const KNOWN: [RegExp, string][] = [
  [/\b(MTA|OMNY|NYCT)\b/i, "MTA (OMNY)"],
  // Prime is a subscription, so it stays apart from shopping.
  [/\b(AMAZON|AMZN) PRIME\b|\bPRIME VIDEO\b/i, "Amazon Prime"],
  [/\b(AMAZON|AMZN)\b/i, "Amazon"],
  [/\bTRADER JOE/i, "Trader Joe's"],
  [/\bUBER\s*\*?\s*EATS\b/i, "Uber Eats"],
  [/\bUBER\b/i, "Uber"],
  [/\bLYFT\b/i, "Lyft"],
  [/\bDOORDASH\b/i, "DoorDash"],
  [/\bSPOTIFY\b/i, "Spotify"],
  [/\bNETFLIX\b/i, "Netflix"],
  [/\bAPPLE\.COM\/BILL\b/i, "Apple"],
  [/\bSTARBUCKS\b/i, "Starbucks"],
  [/\bCHIPOTLE\b/i, "Chipotle"],
  [/\bCVS\b/i, "CVS"],
  [/\bWALGREENS\b/i, "Walgreens"],
  [/\bDUANE READE\b/i, "Duane Reade"],
  [/\bSWEETGREEN\b/i, "Sweetgreen"],
  [/\bDUNKIN\b/i, "Dunkin'"],
  [/\bMCDONALD'?S\b/i, "McDonald's"],
  [/\bTARGET\b/i, "Target"],
  [/\bWAL-?MART\b|\bWM SUPERCENTER\b/i, "Walmart"],
  [/\bWHOLE ?FOODS\b/i, "Whole Foods"],
  [/\b(PAYMENT THANK YOU|CHASE CREDIT CRD|PAYMENT TO CHASE CARD)\b/i, "Card payment"],
  [/\bVENMO\b/i, "Venmo"],
  [/\bZELLE\b/i, "Zelle"],
  [/\bATM\b/i, "ATM withdrawal"],
];

const PREFIXES = /^(SQ \*|TST\* ?|SP \*?|PAYPAL \*|PP\*|POS |DEBIT CARD PURCHASE |PURCHASE AUTHORIZED ON \d\d\/\d\d )/i;
const TRAILING = /\s+(NEW YORK|BROOKLYN|QUEENS|BRONX|STATEN ISLAND|NYC|NY|NJ|CT|PA|CA|USA|US|ST|AVE|BLVD|RD|LLC|INC)$/i;

const BRANDS = new Set(KNOWN.map(([, name]) => name.toLowerCase()));

// True for the names above, which are already exact: "Uber Eats" is not "Uber".
export function isKnownBrand(merchant: string): boolean {
  return BRANDS.has(merchant.trim().toLowerCase());
}

// redactNumbers() turns long numbers into "••1234"; that tail isn't part of a name.
export function stripRedaction(text: string): string {
  return text.replace(/••\d{0,4}/g, " ").replace(/\s+/g, " ").trim();
}

export function cleanMerchant(raw: string): string {
  const description = stripRedaction(raw);
  const known = KNOWN.find(([pattern]) => pattern.test(description));
  if (known) return known[1];

  // Bank reference tails like "PPD ID: 4760039224" or "WEB ID: …".
  let s = description.replace(PREFIXES, "").replace(/\s+(PPD|WEB|CCD|TEL) ID:.*$/i, "");
  s = s.replace(/[#*]+/g, " ");
  // Drop store numbers, phone numbers and reference codes (anything with digits).
  s = s.replace(/\b\S*\d\S*\b/g, " ");
  s = s.replace(/\s+/g, " ").trim();
  // Strip city/state/country words at the end, repeatedly ("BROOKLYN BROOKLYN NY").
  while (TRAILING.test(s)) s = s.replace(TRAILING, "");
  s = s.replace(/[\s\-–,.]+$/, "").trim();

  const words = s.split(" ").slice(0, 3).join(" ");
  if (!words) return (description || raw.trim()).slice(0, 40);
  return words
    .toLowerCase()
    .replace(/(^|[\s'-])\S/g, (c) => c.toUpperCase())
    .replace(/'S\b/g, "'s");
}
