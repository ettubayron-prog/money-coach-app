import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { estimatedMonthlyIncome } from "@/lib/income";
import { todayNY } from "@/lib/dates";
import { shiftMonth } from "@/lib/budget";
import { PageHeader, Loading } from "@/components/page-header";
import { AddCategoryForm, BudgetForm } from "./category-forms";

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
    // The last 3 full months, to compare each budget with what really happens.
    supabase.from("transactions").select("date, amount, category_id").eq("type", "expense").gte("date", `${shiftMonth(thisMonth, -3)}-01`).lt("date", `${thisMonth}-01`).limit(5000),
  ]);
  if (categories.error) throw categories.error;
  if (settings.error) throw settings.error;
  if (expenses.error) throw expenses.error;

  const months = new Set(expenses.data.map((t) => t.date.slice(0, 7))).size || 1;
  const average: Record<string, number> = {};
  for (const t of expenses.data) if (t.category_id) average[t.category_id] = (average[t.category_id] ?? 0) + t.amount / months;

  const monthlyIncome = estimatedMonthlyIncome(
    (paychecks.data ?? []).map((p) => p.net_amount),
    settings.data
  );

  return (
    <div className="flex flex-col gap-8">
      <Link href="/categories/other" className="rounded-2xl bg-card p-4 text-sm font-medium shadow-sm">
        Sort what&apos;s in &quot;Other&quot; →
      </Link>
      <BudgetForm categories={categories.data} monthlyIncome={monthlyIncome} average={average} />
      <AddCategoryForm />
    </div>
  );
}
