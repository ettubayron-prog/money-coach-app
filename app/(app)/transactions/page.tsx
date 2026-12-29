import { ConfirmButton } from "@/components/confirm-button";
import { Suspense } from "react";
import Link from "next/link";
import { olderThan, parseFilters } from "@/lib/activity";
import { z } from "zod";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { deleteTransaction, editTransaction } from "@/lib/ledger";
import { formatMoney } from "@/lib/format";
import { formatDay, todayNY } from "@/lib/dates";
import { monthInfo, shiftMonth } from "@/lib/budget";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FilterChips } from "./filter-chips";
import { fieldClass } from "@/components/form";
import { PageHeader, Loading } from "@/components/page-header";
import { MerchantIcon } from "@/components/merchant-icon";
import { SplitEditor } from "@/components/split-editor";
import { CategoryPicker } from "./category-picker";

async function removeTransaction(formData: FormData) {
  "use server";
  const supabase = await createClient();
  await deleteTransaction(supabase, String(formData.get("id")));
  refresh();
}

const editSchema = z.object({
  id: z.uuid(),
  merchant: z.string().trim().min(1).max(120),
  amount: z.coerce.number().min(0.01).max(100000),
});

async function saveEdit(formData: FormData) {
  "use server";
  const edit = editSchema.safeParse(Object.fromEntries(formData));
  if (!edit.success) return;
  const supabase = await createClient();
  await editTransaction(supabase, edit.data.id, edit.data);
  refresh();
}

export default function TransactionsPage({ searchParams }: PageProps<"/transactions">) {
  return (
    <>
      <PageHeader title="Activity" />
      <Suspense fallback={<Loading />}>
        <TransactionList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const PAGE = 50;
const FIELDS = "id, date, merchant, amount, type, is_recurring, needs_review, category_id, accounts(name), splits:transaction_splits(category_id, amount)";

async function TransactionList({ searchParams }: { searchParams: PageProps<"/transactions">["searchParams"] }) {
  const f = parseFilters(await searchParams);
  const supabase = await createClient();

  let query = supabase.from("transactions").select(FIELDS);
  if (f.q) query = query.ilike("merchant", `%${f.q.replace(/[\\%_]/g, "\\$&")}%`);
  if (f.range) query = query.gte("date", f.range.from).lt("date", f.range.to);
  if (f.account) query = query.eq("account_id", f.account);
  if (f.category) {
    // A split purchase belongs to each of its parts' categories.
    // shortcut: the ids travel in the request address, fine up to a few hundred splits.
    const parts = await supabase.from("transaction_splits").select("transaction_id").eq("category_id", f.category);
    if (parts.error) throw parts.error;
    const ids = parts.data.map((p) => p.transaction_id);
    query = query.or(`category_id.eq.${f.category}${ids.length ? `,id.in.(${ids.join(",")})` : ""}`);
  }
  if (f.before) query = query.or(olderThan(f.before));

  const [result, categories, accounts] = await Promise.all([
    query.order("date", { ascending: false }).order("id", { ascending: false }).limit(PAGE + 1),
    supabase.from("categories").select("id, name").order("sort_order"),
    supabase.from("accounts").select("id, name").order("created_at"),
  ]);
  if (result.error) throw result.error;
  if (categories.error) throw categories.error;
  if (accounts.error) throw accounts.error;
  const data = result.data.slice(0, PAGE);
  const filtered = Boolean(f.q || f.month || f.account || f.category);
  const params = new URLSearchParams(Object.entries({ q: f.q, month: f.month, account: f.account, category: f.category }).filter(([, v]) => v));
  const last = data[data.length - 1];
  const older = result.data.length > PAGE ? `/transactions?${new URLSearchParams([...params, ["before", `${last.date}_${last.id}`]])}` : null;

  const thisMonth = todayNY().slice(0, 7);
  const months = Array.from({ length: 12 }, (_, i) => {
    const ym = shiftMonth(thisMonth, -i);
    return { value: ym, label: monthInfo(ym).label };
  });
  const option = (x: { id: string; name: string }) => ({ value: x.id, label: x.name });
  const catName = (id: string | null) => categories.data.find((c) => c.id === id)?.name ?? "No category";
  // Money in minus money out; transfers move money between your own accounts.
  const net = (rows: typeof data) => rows.reduce((sum, t) => sum + (t.type === "income" ? t.amount : t.type === "expense" ? -t.amount : 0), 0);
  const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${formatMoney(Math.abs(n))}`;

  const search = (
    <div className="flex flex-col gap-3">
      {/* The key refills the field when the filters in the address change. */}
      <form key={params.toString()} role="search" action="/transactions" className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" name="q" defaultValue={f.q} placeholder="Search a place, e.g. Target" aria-label="Search by place" enterKeyHint="search" className={`${fieldClass} pl-9`} />
        {(["month", "account", "category"] as const).map((key) => f[key] && <input key={key} type="hidden" name={key} value={f[key]} />)}
      </form>
      <FilterChips
        current={{ q: f.q, month: f.month, account: f.account, category: f.category }}
        months={months}
        accounts={accounts.data.map(option)}
        categories={categories.data.map(option)}
      />
      {(filtered || f.before) && (
        <Link href="/transactions" className="flex h-11 items-center self-start text-sm text-primary">
          {filtered ? "Clear filters" : "Back to newest"}
        </Link>
      )}
    </div>
  );
  if (data.length === 0)
    return (
      <div className="flex flex-col gap-4">
        {search}
        <p className="text-sm text-muted-foreground">{filtered ? "Nothing matches." : "Nothing yet. Add your first purchase on the Add tab."}</p>
      </div>
    );
  const total = (type: string) => data.filter((t) => t.type === type).reduce((sum, t) => sum + t.amount, 0);

  // Group by day for an easy-to-scan list.
  const days = new Map<string, typeof data>();
  for (const t of data) days.set(t.date, [...(days.get(t.date) ?? []), t]);

  return (
    <div className="flex flex-col gap-5">
      {search}
      {/* Totals only when everything that matched is on screen. */}
      {filtered && !older && !f.before && (
        <p className="flex justify-between text-sm text-muted-foreground">
          <span>Spent <span className="amount text-foreground">{formatMoney(total("expense"))}</span></span>
          <span>Received <span className="amount text-positive">+{formatMoney(total("income"))}</span></span>
        </p>
      )}
      {[...days].map(([date, rows]) => (
        <section key={date} className="flex flex-col gap-2">
          <div className="flex justify-between gap-2">
            <h2 className="section-label">{formatDay(date)}</h2>
            {/* The oldest day on a page may continue on the next one. */}
            {!(older && date === last.date) && <p className="section-label amount">{signed(net(rows))}</p>}
          </div>
          <ul className="flex flex-col divide-y rounded-2xl bg-card px-4">
            {rows.map((t) => (
              <li key={t.id}>
                <details>
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
                    <MerchantIcon name={t.merchant} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px]">{t.merchant}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.splits.length > 0
                          ? `Split · ${t.splits.map((s) => catName(s.category_id)).join(", ")}`
                          : t.type === "expense" ? catName(t.category_id) : t.type === "income" ? "Income" : "Transfer"}
                        {t.needs_review && " (to review)"}
                        {" · "}
                        {t.accounts?.name}
                        {t.is_recurring && " · recurring"}
                      </p>
                    </div>
                    <p className={t.type === "income" ? "amount text-[15px] text-positive" : "amount text-[15px]"}>
                      {t.type === "income" ? "+" : ""}
                      {formatMoney(t.amount)}
                    </p>
                  </summary>
                  <div className="flex flex-col gap-2 pb-3">
                    {t.type === "expense" && t.splits.length === 0 && (
                      <CategoryPicker transactionId={t.id} value={t.category_id} categories={categories.data} label={t.merchant} />
                    )}
                    {t.splits.length > 0 && (
                      <p className="text-sm text-muted-foreground">
                        {t.splits.map((s) => `${catName(s.category_id)} ${formatMoney(s.amount)}`).join(", ")}
                      </p>
                    )}
                    <details>
                      <summary className="flex min-h-11 cursor-pointer items-center text-sm text-primary">Edit amount or name</summary>
                      {/* The key resets the fields after a save. */}
                      <form key={`${t.merchant}|${t.amount}`} action={saveEdit} className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="id" value={t.id} />
                        <label className="flex min-w-40 flex-1 flex-col gap-1 text-xs text-muted-foreground">
                          Name
                          <Input name="merchant" defaultValue={t.merchant} required maxLength={120} className="h-11" />
                        </label>
                        <label className="flex w-28 flex-col gap-1 text-xs text-muted-foreground">
                          Amount
                          <Input name="amount" type="number" inputMode="decimal" step="0.01" min="0.01" max="100000" defaultValue={t.amount} required className="h-11" />
                        </label>
                        <Button type="submit" variant="outline" className="h-11">Save</Button>
                      </form>
                    </details>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      {t.type === "expense" && <SplitEditor transactionId={t.id} total={t.amount} categories={categories.data} splits={t.splits} merchant={t.merchant} />}
                      <form action={removeTransaction} className="ml-auto">
                        <input type="hidden" name="id" value={t.id} />
                        <ConfirmButton message={`Delete ${t.merchant} (${formatMoney(t.amount)})? This can't be undone.`} variant="ghost" className="h-11 px-2 text-destructive" aria-label={`Delete ${t.merchant}`}>Delete</ConfirmButton>
                      </form>
                    </div>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {older && (
        <Link href={older} className="flex h-12 items-center justify-center rounded-2xl border text-[15px] font-medium">
          Load older
        </Link>
      )}
    </div>
  );
}
