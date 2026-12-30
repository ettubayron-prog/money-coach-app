// The math behind the dashboard. Plain functions, no database,
// so they're easy to read and test. Months are "YYYY-MM", dates are "YYYY-MM-DD".

import { cleanMerchant } from "./merchant.ts";

const round2 = (n: number) => Math.round(n * 100) / 100;

export type MonthInfo = { ym: string; start: string; nextStart: string; days: number; label: string };

export function monthInfo(ym: string): MonthInfo {
  const [y, m] = ym.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    ym,
    start: `${ym}-01`,
    nextStart: shiftMonth(ym, 1) + "-01",
    days,
    label: new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }),
  };
}

// shiftMonth("2026-01", -1) → "2025-12"
export function shiftMonth(ym: string, by: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}

// How much of the month has gone by: 0 (not started) … 1 (over).
// Counts today as a full day, so on the 15th of a 30-day month it's 0.5.
export function monthProgress(ym: string, today: string): number {
  const current = today.slice(0, 7);
  if (ym < current) return 1;
  if (ym > current) return 0;
  return Number(today.slice(8, 10)) / monthInfo(ym).days;
}

export type Pace = "over" | "at risk" | "on track" | "no budget";

// "at risk" = you've used more than 20 percentage points more of the budget
// than of the month (e.g. 70% spent with only 45% of the month gone).
export const AT_RISK_POINTS = 0.2;

export function paceOf(spent: number, budget: number, progress: number): Pace {
  if (budget <= 0) return spent > 0 ? "no budget" : "on track";
  if (spent > budget) return "over";
  if (spent / budget - progress > AT_RISK_POINTS) return "at risk";
  return "on track";
}

// If you keep spending at the same speed, where the month ends up.
// Early in the month (first 5 days) a single purchase would blow the
// projection up, so we wait until there's a bit more to go on.
export function projectMonthEnd(spent: number, progress: number, daysInMonth: number): number | null {
  if (progress >= 1) return round2(spent);
  if (progress * daysInMonth < 5) return null;
  return round2(spent / progress);
}

export type Tx = {
  id: string;
  date: string;
  merchant: string;
  amount: number;
  type: string;
  category_id: string | null;
  account_type: string;
  // When a purchase was split, these replace its category. They add up to `amount`.
  splits?: Split[];
};

export type Split = { category_id: string | null; amount: number };

// A split purchase counts once per part, each in its own category.
export function splitLines<T extends { amount: number; category_id: string | null; splits?: Split[] }>(transactions: T[]): T[] {
  return transactions.flatMap((t) => (t.splits?.length ? t.splits.map((s) => ({ ...t, category_id: s.category_id, amount: s.amount })) : [t]));
}

export type CategoryRow = {
  id: string | null; // null = "Not sorted yet"
  name: string;
  budget: number;
  spent: number;
  left: number; // negative = over
  pace: Pace;
  usedPct: number; // spent / budget, 0…∞ (0 when there's no budget)
  projection: number | null;
  top: { id: string; date: string; merchant: string; amount: number }[];
};

export type MonthSummary = {
  month: MonthInfo;
  progress: number;
  rows: CategoryRow[];
  spent: number; // all expenses
  refunds: number; // money back on a credit card (counted as income there)
  budgetTotal: number;
  income: number; // deposits into non-credit accounts this month
  left: number; // income − (spent − refunds)
  projection: number | null;
  needsAttention: number; // over + at risk
};

export function summarizeMonth(input: {
  ym: string;
  today: string;
  categories: { id: string; name: string; monthly_budget: number }[];
  transactions: Tx[]; // only this month's
}): MonthSummary {
  const month = monthInfo(input.ym);
  const progress = monthProgress(input.ym, input.today);
  const expenses = splitLines(input.transactions.filter((t) => t.type === "expense"));

  const rowFor = (id: string | null, name: string, budget: number): CategoryRow => {
    const mine = expenses.filter((t) => t.category_id === id);
    const spent = round2(mine.reduce((s, t) => s + t.amount, 0));
    return {
      id,
      name,
      budget,
      spent,
      left: round2(budget - spent),
      pace: paceOf(spent, budget, progress),
      usedPct: budget > 0 ? spent / budget : 0,
      projection: projectMonthEnd(spent, progress, month.days),
      top: [...mine]
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 3)
        .map(({ id, date, merchant, amount }) => ({ id, date, merchant, amount })),
    };
  };

  const rows = input.categories.map((c) => rowFor(c.id, c.name, c.monthly_budget));
  const known = new Set(input.categories.map((c) => c.id));
  // Spending without a category (or in one that was deleted) still counts.
  const unsorted = expenses.filter((t) => !t.category_id || !known.has(t.category_id));
  if (unsorted.length) {
    const r = rowFor(null, "Not sorted yet", 0);
    const spent = round2(unsorted.reduce((s, t) => s + t.amount, 0));
    rows.push({ ...r, spent, left: -spent, pace: "no budget", top: [...unsorted].sort((a, b) => b.amount - a.amount).slice(0, 3) });
  }

  // Most over first (in dollars), then the ones closest to their limit.
  rows.sort((a, b) => a.left - b.left || b.usedPct - a.usedPct);

  const spent = round2(expenses.reduce((s, t) => s + t.amount, 0));
  const refunds = round2(
    input.transactions.filter((t) => t.type === "income" && t.account_type === "credit").reduce((s, t) => s + t.amount, 0)
  );
  // Income = every deposit into checking/savings/cash (DailyPay, Zelle, logged paychecks…).
  // Money back on a credit card is a refund, counted separately.
  const income = round2(input.transactions.filter((t) => t.type === "income" && t.account_type !== "credit").reduce((s, t) => s + t.amount, 0));
  return {
    month,
    progress,
    rows,
    spent,
    refunds,
    budgetTotal: round2(input.categories.reduce((s, c) => s + c.monthly_budget, 0)),
    income,
    left: round2(income - (spent - refunds)),
    projection: projectMonthEnd(spent, progress, month.days),
    needsAttention: rows.filter((r) => r.pace === "over" || r.pace === "at risk").length,
  };
}

// More than 20% past the budget gets the strong color on Home.
export const isWellOver = (r: { spent: number; budget: number }) => r.budget > 0 && r.spent > r.budget * 1.2;

// Bills and things you need to get to work or class: never suggested as a cut.
// shortcut: matched by name, add a "fixed" column if people rename or add bills that slip through.
const NOT_FLEXIBLE = /phone|subscription|school|tuition|transport|rent|bill|utilit|insurance|loan|card|payment|debt|medic|health/i;

// The category to ease up on when money is short: the most over budget, in dollars.
export function cutBackCategory(rows: CategoryRow[]): CategoryRow | null {
  const over = rows.filter((r) => r.id && r.budget > 0 && r.left < 0 && !NOT_FLEXIBLE.test(r.name));
  return over.sort((a, b) => a.left - b.left)[0] ?? null;
}

// Money sent through these is often to a person: never named on Home.
const PERSON_PAYMENT = /zelle|venmo|cash ?app|^sqc\b/i;

// The store with the most spending in a category, for when its name ("Other") says nothing.
export function topStore(transactions: Tx[], categoryId: string): { merchant: string; total: number } | null {
  const totals = new Map<string, number>();
  for (const t of splitLines(transactions)) {
    if (t.type !== "expense" || t.category_id !== categoryId || PERSON_PAYMENT.test(t.merchant)) continue;
    totals.set(t.merchant, (totals.get(t.merchant) ?? 0) + t.amount);
  }
  const [top] = [...totals].sort((a, b) => b[1] - a[1]);
  return top ? { merchant: top[0], total: round2(top[1]) } : null;
}

export const isOther = (name: string) => name === "Other";

// What you can really spend: the cash left after the card balance and the bills
// coming soon, capped by what's left in the budgets (when any are set). Only a
// cash shortfall makes it negative; a used-up budget just makes it 0.
export function safeToSpend(month: { budgetTotal: number; spent: number; refunds: number }, cash: number, owed: number, billsSoon: number) {
  const available = round2(cash - owed - billsSoon);
  const budgetLeft = month.budgetTotal > 0 ? round2(Math.max(0, month.budgetTotal - (month.spent - month.refunds))) : null;
  const safe = available < 0 || budgetLeft === null ? available : Math.min(available, budgetLeft);
  return { safe, available, budgetLeft };
}

// Is this scheduled payment the same charge as this subscription? "Spotify Premium"
// on the calendar is "Spotify". A name we can't match shows twice, which only
// makes "safe to spend" more careful.
export function isSameBill(scheduled: { name: string; amount: number }, sub: { merchant: string; amount: number }): boolean {
  const key = (name: string) => cleanMerchant(name).toLowerCase();
  return key(scheduled.name) === key(sub.merchant) && Math.abs(scheduled.amount - sub.amount) < 1;
}

export type Bill = { name: string; amount: number; date: string };

// Bills from `from` to `to`: scheduled payments (overdue ones too) plus expected
// subscription charges that aren't already scheduled (same name and amount).
export function billsDue(
  from: string,
  to: string,
  scheduled: { name: string; amount: number; next_due_date: string }[],
  subs: { merchant: string; amount: number; nextDate: string }[]
): Bill[] {
  const due = scheduled.filter((p) => p.next_due_date <= to);
  return [
    ...due.map((p) => ({ name: p.name, amount: p.amount, date: p.next_due_date })),
    ...subs
      .filter((s) => s.nextDate >= from && s.nextDate <= to && !due.some((p) => isSameBill(p, s)))
      .map((s) => ({ name: s.merchant, amount: s.amount, date: s.nextDate })),
  ].sort((a, b) => a.date.localeCompare(b.date));
}
