import { ConfirmButton } from "@/components/confirm-button";
import { Suspense } from "react";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { deleteTransaction } from "@/lib/ledger";
import { formatMoney } from "@/lib/format";
import { formatShortDate } from "@/lib/dates";
import { fieldClass } from "@/components/form";
import { Input } from "@/components/ui/input";
import { PageHeader, Loading } from "@/components/page-header";
import { MerchantIcon } from "@/components/merchant-icon";
import { CategoryPicker } from "./category-picker";

async function removeTransaction(formData: FormData) {
  "use server";
  const supabase = await createClient();
  await deleteTransaction(supabase, String(formData.get("id")));
  refresh();
}

export default function TransactionsPage({ searchParams }: PageProps<"/transactions">) {
  return (
    <>
      <PageHeader title="Activity" back="/" />
      <Suspense fallback={<Loading />}>
        <TransactionList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function TransactionList({ searchParams }: { searchParams: PageProps<"/transactions">["searchParams"] }) {
  const q = String((await searchParams).q ?? "").trim().slice(0, 50);
  const supabase = await createClient();
  const [{ data, error }, categories] = await Promise.all([
    (q
      ? supabase.from("transactions").select("id, date, merchant, amount, type, is_recurring, needs_review, category_id, accounts(name)").ilike("merchant", `%${q.replace(/[\\%_]/g, "\\$&")}%`)
      : supabase.from("transactions").select("id, date, merchant, amount, type, is_recurring, needs_review, category_id, accounts(name)")
    )
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("categories").select("id, name").order("sort_order"),
  ]);
  if (error) throw error;
  if (categories.error) throw categories.error;
  const search = (
    <form role="search" action="/transactions">
      <Input type="search" name="q" defaultValue={q} placeholder="Search a place, e.g. Target" aria-label="Search by place" className={fieldClass} />
    </form>
  );
  if (data.length === 0)
    return (
      <div className="flex flex-col gap-4">
        {search}
        <p className="text-sm text-muted-foreground">{q ? `Nothing matches "${q}".` : "Nothing yet. Add your first purchase on the Add tab."}</p>
      </div>
    );
  const found = data.filter((t) => t.type === "expense").reduce((sum, t) => sum + t.amount, 0);

  // Group by day for an easy-to-scan list.
  const days = new Map<string, typeof data>();
  for (const t of data) days.set(t.date, [...(days.get(t.date) ?? []), t]);

  return (
    <div className="flex flex-col gap-5">
      {search}
      {q && (
        <p className="text-sm text-muted-foreground">
          {data.length} {data.length === 1 ? "result" : "results"}, {formatMoney(found)} spent
        </p>
      )}
      {[...days].map(([date, rows]) => (
        <section key={date}>
          <h2 className="mb-1 text-xs font-medium text-muted-foreground">{formatShortDate(date)}</h2>
          <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
            {rows.map((t) => (
              <li key={t.id} className="flex items-center gap-3 p-3">
                <MerchantIcon name={t.merchant} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{t.merchant}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {t.type === "expense" ? (
                      <CategoryPicker transactionId={t.id} value={t.category_id} categories={categories.data} label={t.merchant} />
                    ) : t.type === "income" ? "Income" : "Transfer"}
                    {t.needs_review && " (to review)"}
                    {" · "}
                    {t.accounts?.name}
                    {t.is_recurring && " · recurring"}
                  </p>
                </div>
                <p className="text-sm font-medium tabular-nums">
                  {t.type === "income" ? "+" : ""}
                  {formatMoney(t.amount)}
                </p>
                <form action={removeTransaction}>
                  <input type="hidden" name="id" value={t.id} />
                  <ConfirmButton message={`Delete ${t.merchant} (${formatMoney(t.amount)})? This can't be undone.`} variant="ghost" size="sm" aria-label={`Delete ${t.merchant}`}>✕</ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
