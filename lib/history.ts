import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { monthInfo, shiftMonth, splitLines } from "./budget";

const round2 = (n: number) => Math.round(n * 100) / 100;

export type History = {
  months: { ym: string; label: string; income: number; spent: number; left: number }[];
  avgLeft: number | null; // average money left over per month (income − net spending)
  categories: { name: string; budget: number; avgSpent: number }[];
  merchants: { merchant: string; perMonth: number; recurring: boolean }[];
};

// Your last `count` full months (not the current one): what came in, what
// went out, and where it went. Used by Goals and by the AI suggestions.
export async function recentHistory(supabase: SupabaseClient<Database>, today: string, count = 3): Promise<History> {
  const thisMonth = today.slice(0, 7);
  const first = shiftMonth(thisMonth, -count);
  const start = `${first}-01`;
  const end = `${thisMonth}-01`;

  const [txs, categories] = await Promise.all([
    supabase
      .from("transactions")
      .select("date, merchant, amount, type, category_id, is_recurring, accounts(type), splits:transaction_splits(category_id, amount)")
      .gte("date", start)
      .lt("date", end)
      .neq("type", "transfer")
      .limit(5000),
    supabase.from("categories").select("id, name, monthly_budget").order("sort_order"),
  ]);
  if (txs.error) throw txs.error;
  if (categories.error) throw categories.error;

  const months = Array.from({ length: count }, (_, i) => {
    const ym = shiftMonth(first, i);
    const mine = txs.data.filter((t) => t.date.startsWith(ym));
    const spent = mine.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const refunds = mine.filter((t) => t.type === "income" && t.accounts?.type === "credit").reduce((s, t) => s + t.amount, 0);
    const income = mine.filter((t) => t.type === "income" && t.accounts?.type !== "credit").reduce((s, t) => s + t.amount, 0);
    return { ym, label: monthInfo(ym).label, income: round2(income), spent: round2(spent - refunds), left: round2(income - (spent - refunds)) };
  });
  // Months before you started using the app would count as $0, so skip them.
  const used = months.filter((m) => m.income > 0 || m.spent > 0);

  const expenses = txs.data.filter((t) => t.type === "expense");
  const perMerchant = new Map<string, { total: number; recurring: boolean }>();
  for (const t of expenses) {
    const m = perMerchant.get(t.merchant) ?? { total: 0, recurring: false };
    perMerchant.set(t.merchant, { total: m.total + t.amount, recurring: m.recurring || t.is_recurring });
  }
  const n = Math.max(1, used.length);

  return {
    months: used,
    avgLeft: used.length ? round2(used.reduce((s, m) => s + m.left, 0) / used.length) : null,
    categories: categories.data.map((c) => ({
      name: c.name,
      budget: c.monthly_budget,
      avgSpent: round2(splitLines(expenses).filter((t) => t.category_id === c.id).reduce((s, t) => s + t.amount, 0) / n),
    })),
    merchants: [...perMerchant]
      .map(([merchant, m]) => ({ merchant, perMonth: round2(m.total / n), recurring: m.recurring }))
      .sort((a, b) => b.perMonth - a.perMonth)
      .slice(0, 15),
  };
}
