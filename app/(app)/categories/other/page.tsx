import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import { formatShortDate } from "@/lib/dates";
import { PageHeader, Loading } from "@/components/page-header";
import { MerchantIcon } from "@/components/merchant-icon";
import { Select } from "@/components/select";
import { Button } from "@/components/ui/button";
import { moveMerchant, moveOne } from "./actions";

export default function SortOtherPage({ searchParams }: PageProps<"/categories/other">) {
  return (
    <>
      <PageHeader title="Sort Other" back="/categories" />
      <Suspense fallback={<Loading />}>
        <List searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function List({ searchParams }: { searchParams: PageProps<"/categories/other">["searchParams"] }) {
  // The store Home sent you to sort goes first.
  const { store } = await searchParams;
  const supabase = await createClient();
  const categories = await supabase.from("categories").select("id, name").order("sort_order");
  if (categories.error) throw categories.error;
  const other = categories.data.find((c) => c.name === "Other");
  if (!other) return <p className="text-sm text-muted-foreground">You don&apos;t have an &quot;Other&quot; category.</p>;
  const targets = categories.data.filter((c) => c.id !== other.id);

  const { data, error } = await supabase
    .from("transactions")
    .select("id, date, merchant, amount")
    .eq("type", "expense")
    .eq("category_id", other.id)
    .order("date", { ascending: false })
    .limit(1000);
  if (error) throw error;
  if (data.length === 0) return <p className="text-sm text-muted-foreground">Nothing left in Other.</p>;

  const stores = new Map<string, typeof data>();
  for (const t of data) stores.set(t.merchant, [...(stores.get(t.merchant) ?? []), t]);
  const total = (rows: typeof data) => rows.reduce((s, t) => s + t.amount, 0);

  const picker = (label: string) => (
    <>
      <input type="hidden" name="from" value={other.id} />
      <div className="min-w-0 flex-1">
        <Select name="category_id" required defaultValue="" aria-label={label}>
          <option value="" disabled>Move to…</option>
          {targets.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>
      </div>
      <Button type="submit" variant="outline" className="h-11">Move</Button>
    </>
  );

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        {formatMoney(total(data))} in {data.length} purchases, all time. Moving a store takes all its purchases. Big stores and Zelle are still asked each time. Need
        a new category, like Family? Add it on Budgets first.
      </p>
      <ul className="flex flex-col gap-3">
        {[...stores]
          .sort((a, b) => Number(b[0] === store) - Number(a[0] === store) || total(b[1]) - total(a[1]))
          .map(([merchant, rows]) => (
            <li key={merchant} className="flex flex-col gap-3 rounded-2xl bg-card p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <MerchantIcon name={merchant} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{merchant}</p>
                  <p className="text-xs text-muted-foreground">{rows.length} {rows.length === 1 ? "purchase" : "purchases"}</p>
                </div>
                <p className="text-sm font-semibold tabular-nums">{formatMoney(total(rows))}</p>
              </div>
              <form action={moveMerchant} className="flex gap-2">
                <input type="hidden" name="merchant" value={merchant} />
                {picker(`Move all from ${merchant}`)}
              </form>
              {rows.length > 1 && (
                <details>
                  <summary className="cursor-pointer text-xs text-muted-foreground">Or one by one</summary>
                  <ul className="mt-2 flex flex-col gap-3">
                    {rows.map((t) => (
                      <li key={t.id} className="flex flex-col gap-1">
                        <p className="text-xs tabular-nums">{formatShortDate(t.date)} · {formatMoney(t.amount)}</p>
                        <form action={moveOne} className="flex gap-2">
                          <input type="hidden" name="id" value={t.id} />
                          {picker(`Move ${formatMoney(t.amount)} on ${formatShortDate(t.date)}`)}
                        </form>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          ))}
      </ul>
    </div>
  );
}
