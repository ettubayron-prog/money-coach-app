import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import { formatShortDate, todayNY } from "@/lib/dates";
import { monthInfo, shiftMonth, summarizeMonth, type CategoryRow, type Pace } from "@/lib/budget";
import { cn } from "@/lib/utils";
import { Loading, PageHeader } from "@/components/page-header";
import { MerchantIcon } from "@/components/merchant-icon";
import { SixMonthTrend } from "../six-month-trend";

// The month comes from the address (?m=2026-10), so the arrows are plain links.
export default function InsightsPage({ searchParams }: PageProps<"/insights">) {
  return (
    <>
      <PageHeader title="Insights" back="/more" />
      <Suspense fallback={<Loading />}>
        <Insights searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Insights({ searchParams }: { searchParams: PageProps<"/insights">["searchParams"] }) {
  const m = (await searchParams).m;
  // createClient() first: it marks the page as per-request, which Next
  // requires before reading the clock (todayNY).
  const supabase = await createClient();
  const today = todayNY();
  const currentYm = today.slice(0, 7);
  const ym = typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) && m <= currentYm ? m : currentYm;
  const month = monthInfo(ym);
  const isCurrent = ym === currentYm;

  const [categories, txs] = await Promise.all([
    supabase.from("categories").select("id, name, monthly_budget").order("sort_order"),
    supabase
      .from("transactions")
      .select("id, date, merchant, amount, type, category_id, is_recurring, accounts(type), splits:transaction_splits(category_id, amount)")
      .gte("date", shiftMonth(ym, -5) + "-01")
      .lt("date", month.nextStart)
      .neq("type", "transfer")
      .limit(5000),
  ]);
  for (const r of [categories, txs]) if (r.error) throw r.error;

  const all = txs.data!.map((t) => ({ ...t, account_type: t.accounts?.type ?? "" }));
  const s = summarizeMonth({
    ym,
    today,
    categories: categories.data!,
    transactions: all.filter((t) => t.date >= month.start),
  });
  const trend = Array.from({ length: 6 }, (_, i) => {
    const key = shiftMonth(ym, i - 5);
    const spent = all.filter((t) => t.type === "expense" && t.date.startsWith(key)).reduce((sum, t) => sum + t.amount, 0);
    return { label: monthInfo(key).label.slice(0, 3), spent: Math.round(spent * 100) / 100, used: all.some((t) => t.date.startsWith(key)) };
  }).filter((m) => m.used); // a month with no data isn't a $0 month
  const places = new Map<string, { total: number; n: number }>();
  for (const t of all.filter((t) => t.type === "expense" && t.date >= month.start && t.date < month.nextStart)) {
    const p = places.get(t.merchant) ?? { total: 0, n: 0 };
    places.set(t.merchant, { total: p.total + t.amount, n: p.n + 1 });
  }
  const topPlaces = [...places].sort((a, b) => b[1].total - a[1].total).slice(0, 6);
  const placesMax = topPlaces[0]?.[1].total ?? 1;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-1">
        <Link href={`/insights?m=${shiftMonth(ym, -1)}`} aria-label="Previous month" className="-ml-3 p-3 text-muted-foreground">
          <ChevronLeft className="size-5" />
        </Link>
        <h2 className="flex-1 text-center font-semibold">{month.label}</h2>
        {isCurrent ? (
          <span className="size-11" />
        ) : (
          <Link href={`/insights?m=${shiftMonth(ym, 1)}`} aria-label="Next month" className="-mr-3 p-3 text-muted-foreground">
            <ChevronRight className="size-5" />
          </Link>
        )}
      </div>

      <dl className="flex flex-col divide-y rounded-2xl bg-card px-4">
        {[
          ["Income", s.income],
          ["Spent", s.spent - s.refunds],
          ["Left", s.left],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between py-3">
            <dt>{label}</dt>
            <dd className={cn("amount", Number(value) < 0 && "text-warning")}>{formatMoney(Number(value))}</dd>
          </div>
        ))}
      </dl>

      {isCurrent && s.projection !== null && s.spent > 0 && s.projection > s.budgetTotal && (
        <p className="rounded-2xl bg-warning-bg px-4 py-3 text-sm text-warning">
          On pace to spend {formatMoney(s.projection)}, over your {formatMoney(s.budgetTotal)} budget.
        </p>
      )}

      {s.spent === 0 ? (
        <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground shadow-sm">
          No spending in {month.label} yet.{" "}
          <Link href={`/insights?m=${shiftMonth(ym, -1)}`} className="underline underline-offset-2">
            See {monthInfo(shiftMonth(ym, -1)).label}
          </Link>
        </p>
      ) : (
        <section className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <h2 className="section-label">Categories</h2>
              <p className="text-xs text-muted-foreground">
                {s.needsAttention ? `${s.needsAttention} need attention` : "All on track"}
                {isCurrent && ` · ${Math.round(s.progress * 100)}% of the month gone`}
              </p>
            </div>
            <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
              {s.rows.filter((r) => r.budget > 0 || r.spent > 0).map((r) => (
                <CategoryItem key={r.id ?? "unsorted"} row={r} progress={s.progress} showProjection={isCurrent} />
              ))}
            </ul>
          </section>
      )}

      {topPlaces.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="section-label">Where it went</h2>
          <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
            {topPlaces.map(([name, p]) => (
              <li key={name} className="flex items-center gap-3 p-3">
                <MerchantIcon name={name} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-medium">{name}</p>
                    <p className="text-sm font-medium tabular-nums">{formatMoney(p.total)}</p>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-muted" aria-hidden>
                    <div className="h-1.5 rounded-full bg-foreground" style={{ width: `${(p.total / placesMax) * 100}%` }} />
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{p.n} {p.n === 1 ? "time" : "times"}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {trend.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="section-label">Last 6 months</h2>
          <SixMonthTrend months={trend} budgetTotal={s.budgetTotal} />
        </section>
      )}

      <Link href="/categories" className="flex h-11 items-center text-sm font-medium text-primary">
        Edit budgets
      </Link>
    </div>
  );
}

const PACE_LABEL: Record<Pace, string> = { over: "Over", "at risk": "At risk", "on track": "On track", "no budget": "No budget" };

function CategoryItem({ row: r, progress, showProjection }: { row: CategoryRow; progress: number; showProjection: boolean }) {
  const over = r.pace === "over";
  return (
    <li>
      <details className="group">
        <summary className="flex cursor-pointer list-none flex-col gap-2 p-3 [&::-webkit-details-marker]:hidden">
          <div className="flex items-baseline gap-2">
            <p className="min-w-0 flex-1 truncate text-sm font-medium">{r.name}</p>
            <span
              className={cn(
                "shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium",
                over || r.pace === "at risk" ? "bg-warning-bg text-warning" : "bg-muted text-muted-foreground"
              )}
            >
              {PACE_LABEL[r.pace]}
            </span>
          </div>
          {r.budget > 0 && (
            // Bar = share of the budget used. Tick mark = share of the month gone.
            <div className="relative h-2 rounded-full bg-muted" aria-hidden>
              <div
                className={cn("h-2 rounded-full", over || r.pace === "at risk" ? "bg-warning-bar" : "bg-foreground")}
                style={{ width: `${Math.min(100, r.usedPct * 100)}%` }}
              />
              {progress < 1 && <div className="absolute -top-0.5 h-3 w-0.5 bg-foreground" style={{ left: `${progress * 100}%` }} />}
            </div>
          )}
          <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
            <span>
              {formatMoney(r.spent)}
              {r.budget > 0 && ` of ${formatMoney(r.budget)}`}
            </span>
            {r.budget > 0 && (
              <span className={cn(over && "font-medium text-warning")}>
                {over ? `${formatMoney(-r.left)} over` : `${formatMoney(r.left)} left`}
              </span>
            )}
          </div>
          {showProjection && r.budget > 0 && r.projection !== null && r.projection > r.budget && !over && (
            <p className="text-xs text-muted-foreground">On pace for {formatMoney(r.projection)} by month end.</p>
          )}
        </summary>
        {r.name === "Other" && (
          <Link href="/categories/other" className="block px-3 pb-2 text-xs underline underline-offset-2">Sort these into real categories</Link>
        )}
        {r.top.length > 0 && (
          <ul className="flex flex-col gap-1 px-3 pb-3 text-xs">
            <li className="text-muted-foreground">Biggest purchases</li>
            {r.top.map((t) => (
              <li key={t.id} className="flex justify-between tabular-nums">
                <span className="truncate">
                  {formatShortDate(t.date)} · {t.merchant}
                </span>
                <span>{formatMoney(t.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </details>
    </li>
  );
}
