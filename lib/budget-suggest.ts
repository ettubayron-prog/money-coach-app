// Budget suggestions from what really happened in the last full months.
import { shiftMonth, splitLines, type Split } from "./budget.ts";

export type Past = {
  date: string;
  merchant: string;
  amount: number;
  type: string;
  category_id: string | null;
  is_recurring: boolean;
  splits?: Split[];
};

export const lastFullMonths = (today: string) => [-3, -2, -1].map((by) => shiftMonth(today.slice(0, 7), by));

// Added as whole cents, so $0.10 + $0.20 is exactly $0.30 when compared with a budget.
const sum = (rows: { amount: number }[]) => rows.reduce((s, r) => s + Math.round(r.amount * 100), 0) / 100;
const mostlyBills = (rows: { amount: number; is_recurring: boolean }[]) => sum(rows.filter((t) => t.is_recurring)) > sum(rows) / 2;

// Category id → suggested monthly budget, in whole dollars.
export function suggestBudgets(transactions: Past[], today: string): Record<string, number> {
  const window = lastFullMonths(today);
  const expenses = splitLines(transactions.filter((t) => t.type === "expense" && window.includes(t.date.slice(0, 7))));
  // A month with no spending at all means the app wasn't in use: skip it, don't count $0.
  const months = window.filter((m) => expenses.some((t) => t.date.startsWith(m)));
  const current = splitLines(transactions.filter((t) => t.type === "expense" && t.is_recurring && t.date.startsWith(today.slice(0, 7))));
  const out: Record<string, number> = {};

  for (const id of new Set(expenses.map((t) => t.category_id))) {
    if (!id) continue;
    const mine = expenses.filter((t) => t.category_id === id);
    const recurring = mine.filter((t) => t.is_recurring).sort((a, b) => a.date.localeCompare(b.date));
    let amount: number;
    if (mostlyBills(mine)) {
      // Mostly bills: what each one charged in its latest month (a weekly one charges
      // several times), rounded up to the next $5. This month counts once it has posted
      // as many times, so a half-posted month doesn't lower it.
      const perMerchant = [...new Set([...recurring, ...current.filter((t) => t.category_id === id)].map((t) => t.merchant))].map((merchant) => {
        const before = recurring.filter((t) => t.merchant === merchant);
        const last = before.filter((t) => t.date.startsWith(before.at(-1)!.date.slice(0, 7)));
        const now = current.filter((t) => t.category_id === id && t.merchant === merchant);
        return sum(now.length && now.length >= last.length ? now : last);
      });
      amount = Math.ceil(Math.round(sum(perMerchant.map((amount) => ({ amount }))) * 100) / 500) * 5;
    } else {
      const totals = months.map((m) => sum(mine.filter((t) => t.date.startsWith(m)))).sort((a, b) => a - b);
      const mid = Math.floor(totals.length / 2);
      amount = Math.round(totals.length % 2 ? totals[mid] : (totals[mid - 1] + totals[mid]) / 2);
    }
    if (amount > 0) out[id] = amount;
  }
  return out;
}

// Categories that spent more than today's budget in each of the last 3 full months.
export function overThreeMonths<C extends { id: string; monthly_budget: number }>(categories: C[], transactions: Past[], today: string): C[] {
  const expenses = splitLines(transactions.filter((t) => t.type === "expense"));
  return categories.filter(
    (c) =>
      c.monthly_budget > 0 &&
      lastFullMonths(today).every((m) => sum(expenses.filter((t) => t.category_id === c.id && t.date.startsWith(m))) > c.monthly_budget)
  );
}

// Of the categories over 3 months in a row, a bill that costs more than its budget
// means the budget is wrong, not the spending.
export function splitOverBudget<C extends { id: string; monthly_budget: number }>(categories: C[], transactions: Past[], today: string) {
  const over = overThreeMonths(categories, transactions, today);
  const suggested = suggestBudgets(transactions, today);
  const window = lastFullMonths(today);
  const recent = splitLines(transactions.filter((t) => t.type === "expense" && window.includes(t.date.slice(0, 7))));
  const isBill = (c: C) => suggested[c.id] > c.monthly_budget && mostlyBills(recent.filter((t) => t.category_id === c.id));
  return {
    bills: over.filter(isBill).map((c) => ({ ...c, suggested: suggested[c.id] })),
    others: over.filter((c) => !isBill(c)),
  };
}
