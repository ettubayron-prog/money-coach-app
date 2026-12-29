import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { estimatedMonthlyIncome } from "@/lib/income";
import { todayNY } from "@/lib/dates";
import { shiftMonth, splitLines } from "@/lib/budget";
import { PageHeader, Loading } from "@/components/page-header";
import { suggestBudgets } from "@/lib/budget-suggest";
import { AddCategoryForm, BudgetForm } from "./category-forms";
import { Suggestions } from "./suggestions";

export default function CategoriesPage() {
  return (
    <>
      <PageHeader title="Budgets" back="/more" />
      <Suspense fallback={<Loading />}>
        <Budgets />
      </Suspense>
    </>
  );
}

async function Budgets() {
  const supabase = await createClient();
  const thisMonth = todayNY().slice(0, 7); // after createClient, see Home
  const [categories, settings, paychecks, expenses] = await Promise.all([
    supabase.from("categories").select("*").order("sort_order"),
    supabase.from("user_settings").select("hourly_rate, take_home_percent").single(),
    supabase.from("paychecks").select("net_amount").order("pay_date", { ascending: false }).limit(8),
    // The last 3 full months, to compare each budget with what really happens, plus this one for bills.
    supabase.from("transactions").select("date, merchant, amount, type, is_recurring, category_id, splits:transaction_splits(category_id, amount)").eq("type", "expense").gte("date", `${shiftMonth(thisMonth, -3)}-01`).lt("date", `${shiftMonth(thisMonth, 1)}-01`).limit(5000),
  ]);
  if (categories.error) throw categories.error;
  if (settings.error) throw settings.error;
  if (expenses.error) throw expenses.error;

  const full = expenses.data.filter((t) => !t.date.startsWith(thisMonth));
  const months = new Set(full.map((t) => t.date.slice(0, 7))).size || 1;
  const average: Record<string, number> = {};
  for (const t of splitLines(full)) if (t.category_id) average[t.category_id] = (average[t.category_id] ?? 0) + t.amount / months;

  const monthlyIncome = estimatedMonthlyIncome(
    (paychecks.data ?? []).map((p) => p.net_amount),
    settings.data
  );

  const suggested = suggestBudgets(expenses.data, todayNY());
  const suggestions = categories.data
    .filter((c) => suggested[c.id] !== undefined && suggested[c.id] !== c.monthly_budget)
    .map((c) => ({ id: c.id, name: c.name, current: c.monthly_budget, suggested: suggested[c.id] }));

  return (
    <div className="flex flex-col gap-8">
      <Link href="/categories/other" className="rounded-2xl bg-card p-4 text-sm font-medium shadow-sm">
        Sort what&apos;s in &quot;Other&quot; →
      </Link>
      <Suggestions rows={suggestions} />
      {/* The key reloads the fields after a suggestion is saved. */}
      <BudgetForm key={categories.data.map((c) => c.monthly_budget).join()} categories={categories.data} monthlyIncome={monthlyIncome} average={average} />
      <AddCategoryForm />
    </div>
  );
}
