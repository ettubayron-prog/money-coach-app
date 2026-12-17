// Finds subscriptions and other repeating charges in your spending.
// Plain code, no AI: same merchant, similar amount, regular gap between charges.
// No imports, like lib/budget.ts, so it's easy to test.

const round2 = (n: number) => Math.round(n * 100) / 100;
const DAY = 86_400_000;

export type Charge = { date: string; merchant: string; amount: number; description: string };

export type Cadence = "weekly" | "every 2 weeks" | "monthly" | "yearly";
const CADENCES: { name: Cadence; days: number; min: number; max: number }[] = [
  { name: "weekly", days: 7, min: 6, max: 8 },
  { name: "every 2 weeks", days: 14, min: 12, max: 16 },
  { name: "monthly", days: 30.44, min: 26, max: 35 },
  { name: "yearly", days: 365, min: 350, max: 380 },
];

export type Subscription = {
  merchant: string;
  cadence: Cadence;
  amount: number; // the latest charge
  perMonth: number;
  perYear: number;
  lastDate: string;
  nextDate: string;
  charges: number;
  priceUp: { from: number; to: number } | null;
  description: string; // the bank's text, for matching offers
};

const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const addDays = (date: string, n: number) => new Date(Date.parse(date) + n * DAY).toISOString().slice(0, 10);

// Bills whose amount changes a little every month (phone, internet, power, insurance).
const BILL = /auto ?pay|t-?mobile|verizon|at&t|xfinity|comcast|spectrum|optimum|fios|cox\b|frontier|mint mobile|visible|con ?ed|national grid|insurance|geico|progressive|electric|water bill/i;
// Places you visit often but that are purchases, not subscriptions.
const NOT_SUB = /uber ?eats|doordash|grubhub|seamless|dunkin|mcdonald|starbucks|chipotle|target|walmart|laundry|zelle|venmo|cash ?app|amazon$/i;

// Splits one merchant's charges into groups of similar amounts, so Apple at $21.78
// and Apple at $0.99 are judged separately. Bills stay in one group.
function amountGroups(merchant: string, list: Charge[]): Charge[][] {
  if (BILL.test(merchant)) return [list];
  const sorted = [...list].sort((a, b) => a.amount - b.amount);
  const groups: Charge[][] = [];
  for (const c of sorted) {
    const g = groups[groups.length - 1];
    if (g && c.amount - g[g.length - 1].amount <= Math.max(1, g[g.length - 1].amount * 0.05)) g.push(c);
    else groups.push([c]);
  }
  return groups;
}

export function findSubscriptions(charges: Charge[], today: string): Subscription[] {
  const byMerchant = new Map<string, Charge[]>();
  for (const c of charges) byMerchant.set(c.merchant, [...(byMerchant.get(c.merchant) ?? []), c]);

  const found: Subscription[] = [];
  for (const [merchant, all] of byMerchant) {
    if (NOT_SUB.test(merchant)) continue;
    const bill = BILL.test(merchant);
    for (const list of amountGroups(merchant, all)) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));

    // Same-amount charges only: a coffee shop you visit often isn't a subscription.
    const mid = median(sorted.map((c) => c.amount));
    const similar = sorted.filter((c) => Math.abs(c.amount - mid) <= Math.max(1, mid * (bill ? 0.5 : 0.2)));
    if (similar.length < 2 || similar.length < sorted.length * 0.6) continue;

    const gaps = similar.slice(1).map((c, i) => days(similar[i].date, c.date));
    const cadence = CADENCES.find((k) => {
      const fits = gaps.filter((g) => g >= k.min && g <= k.max).length;
      return fits >= Math.max(1, Math.ceil(gaps.length * 0.7));
    });
    if (!cadence) continue;
    // Weekly and faster need 4 charges (too easy to be a habit). Monthly needs 3, or 2 of the
    // exact same amount; yearly can't wait 3 years.
    const sameAmount = similar.every((c) => Math.abs(c.amount - similar[0].amount) < 0.01);
    const need = cadence.days < 20 ? 4 : cadence.name === "monthly" ? (sameAmount ? 2 : 3) : 2;
    if (similar.length < need) continue;

    const last = similar[similar.length - 1];
    // Stopped? No charge for 1.5× the usual gap means it was probably cancelled.
    if (days(last.date, today) > cadence.days * 1.5 + 3) continue;

    const prev = similar[similar.length - 2];
    const priceUp = last.amount > prev.amount * 1.03 && last.amount - prev.amount >= 0.5 ? { from: prev.amount, to: last.amount } : null;
    const perMonth = round2((last.amount * 30.44) / cadence.days);
    found.push({
      merchant,
      cadence: cadence.name,
      amount: last.amount,
      perMonth,
      perYear: round2(perMonth * 12),
      lastDate: last.date,
      nextDate: addDays(last.date, Math.round(cadence.days)),
      charges: similar.length,
      priceUp,
      description: last.description,
    });
    }
  }
  return found.sort((a, b) => b.perMonth - a.perMonth);
}

// Services that do the same job. Paying for two in one group is worth a look.
const SAME_JOB: { job: string; pattern: RegExp }[] = [
  { job: "music streaming", pattern: /spotify|apple ?music|youtube ?music|pandora|tidal|amazon ?music|deezer/i },
  { job: "video streaming", pattern: /netflix|hulu|disney|\bmax\b|hbo|peacock|paramount|youtube ?premium|prime ?video|crunchyroll/i },
  { job: "delivery memberships", pattern: /dashpass|doordash|uber ?one|grubhub|instacart/i },
  { job: "cloud storage", pattern: /icloud|google ?one|dropbox|onedrive/i },
];

export function sameJobGroups(subs: Subscription[]) {
  return SAME_JOB.map(({ job, pattern }) => ({ job, subs: subs.filter((s) => pattern.test(s.merchant) || pattern.test(s.description)) })).filter(
    (g) => g.subs.length >= 2
  );
}

// Bank fees and interest: money that buys nothing.
export const FEE = /\b(FEE|FEES|INTEREST CHARGE|PURCHASE INTEREST|LATE PAYMENT|OVERDRAFT|NSF|INSUFFICIENT FUNDS|FOREIGN TRANSACTION|SERVICE CHARGE)\b/i;
