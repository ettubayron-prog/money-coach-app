import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import { addDays, formatShortDate, todayNY } from "@/lib/dates";
import { billsDue, monthInfo, safeToSpend, shiftMonth, summarizeMonth, type CategoryRow, type Pace } from "@/lib/budget";
import { cardStatus, daysBetween } from "@/lib/card";
import { loadSubscriptions } from "@/lib/load-subscriptions";
import { goalPlan } from "@/lib/goals";
import { cn } from "@/lib/utils";
import { Loading } from "@/components/page-header";
import { MerchantIcon } from "@/components/merchant-icon";
import { SixMonthTrend } from "./six-month-trend";
import { AutoSync } from "./bank/bank-client";

// The month comes from the address (?m=2026-10), so the arrows are plain links.
export default function DashboardPage({ searchParams }: PageProps<"/">) {
  return (
    <>
      <AutoSync />
      <Suspense fallback={<Loading />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const m = (await searchParams).m;
  // createClient() first: it marks the page as per-request, which Next
  // requires before reading the clock (todayNY).
  const supabase = await createClient();
  const today = todayNY();
  const currentYm = today.slice(0, 7);
  const ym = typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) && m <= currentYm ? m : currentYm;
  const month = monthInfo(ym);
  const trendStart = shiftMonth(ym, -5) + "-01";

  const [categories, txs, accounts, goals, payments] = await Promise.all([
    supabase.from("categories").select("id, name, monthly_budget").order("sort_order"),
    supabase
      .from("transactions")
      .select("id, date, merchant, amount, type, category_id, accounts(type)")
      .gte("date", trendStart)
      .lt("date", month.nextStart)
      .neq("type", "transfer")
      .limit(5000),
    supabase.from("accounts").select("*").order("created_at").order("name"),
    supabase.from("savings_goals").select("*").order("target_date"),
    supabase.from("scheduled_payments").select("name, amount, next_due_date"),
  ]);
  for (const r of [categories, txs, accounts, goals, payments]) if (r.error) throw r.error;
  const cards = { data: accounts.data!.filter((a) => a.type === "credit") };
  // Net worth: what's in your accounts minus what you owe on cards.
  const have = accounts.data!.filter((a) => a.type !== "credit").reduce((sum, a) => sum + a.current_balance, 0);
  const owe = cards.data.reduce((sum, a) => sum + Math.max(0, a.current_balance), 0);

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
    return { label: monthInfo(key).label.slice(0, 3), spent: Math.round(spent * 100) / 100 };
  });
  const isCurrent = ym === currentYm;
  const catName = new Map(categories.data!.map((c) => [c.id, c.name]));
  // Newest first, only up to today (the list is for "what just happened").
  const recent = all
    .filter((t) => t.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 8);
  const places = new Map<string, { total: number; n: number }>();
  for (const t of all.filter((t) => t.type === "expense" && t.date >= month.start && t.date < month.nextStart)) {
    const p = places.get(t.merchant) ?? { total: 0, n: 0 };
    places.set(t.merchant, { total: p.total + t.amount, n: p.n + 1 });
  }
  const topPlaces = [...places].sort((a, b) => b[1].total - a[1].total).slice(0, 6);
  const placesMax = topPlaces[0]?.[1].total ?? 1;
  // Expected charges; one up to 3 days late still counts as coming.
  const subs = isCurrent ? await loadSubscriptions(supabase, today) : [];
  const upcoming = subs.filter((x) => x.nextDate >= today);
  // Today counts as a day you can still spend.
  const daysLeft = month.days - Number(today.slice(8, 10)) + 1;
  const usedPct = s.income > 0 ? (s.spent - s.refunds) / s.income : 0;
  // Bills in the next 14 days (about one paycheck): the calendar's plus subscriptions not already on it.
  const bills = billsDue(addDays(today, -3), addDays(today, 14), payments.data!, subs).reduce((sum, b) => sum + b.amount, 0);
  // Only with a bank account to compare against; past months just show what was left.
  const hasCash = isCurrent && accounts.data!.some((a) => a.type !== "credit");
  const safe = hasCash ? safeToSpend(s.left, have, owe, bills) : s.left;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center gap-1">
        <Link href={`/?m=${shiftMonth(ym, -1)}`} aria-label="Previous month" className="-ml-2 p-2 text-muted-foreground">
          <ChevronLeft className="size-5" />
        </Link>
        <h1 className="flex-1 text-2xl font-semibold">{month.label}</h1>
        {!isCurrent && (
          <Link href={`/?m=${shiftMonth(ym, 1)}`} aria-label="Next month" className="p-2 text-muted-foreground">
            <ChevronRight className="size-5" />
          </Link>
        )}
      </header>

      {/* The three numbers that matter most. */}
      <section className="flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-sm" aria-label="Month summary">
        <p className="text-sm text-muted-foreground">{!hasCash ? "Left this month" : safe < 0 ? "You're short" : "Safe to spend"}</p>
        <p className={cn("text-5xl font-semibold tabular-nums", safe < 0 ? "text-destructive" : "text-emerald-700 dark:text-emerald-400")}>{formatMoney(Math.abs(safe))}</p>
        {isCurrent && safe > 0 && (
          <p className="-mt-2 text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{formatMoney(safe / daysLeft)}</span> a day · {daysLeft} {daysLeft === 1 ? "day" : "days"} left
          </p>
        )}
        {hasCash && safe < s.left && (
          <p className={cn("rounded-2xl px-3 py-2 text-sm", safe < 0 ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground")}>
            {formatMoney(have)} in accounts
            {owe > 0 && ` − ${formatMoney(owe)} card`}
            {bills > 0 && ` − ${formatMoney(bills)} bills (14 days)`}
          </p>
        )}
        {s.income > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="h-3 rounded-full bg-muted" aria-hidden>
              <div
                className={cn("h-3 rounded-full", usedPct > 1 ? "bg-destructive" : usedPct > 0.85 ? "bg-amber-500" : "bg-primary")}
                style={{ width: `${Math.min(100, usedPct * 100)}%` }}
              />
            </div>
            <p className="text-sm text-muted-foreground">{Math.round(usedPct * 100)}% used</p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Income" value={formatMoney(s.income)} />
          <Stat label="Spent" value={formatMoney(s.spent - s.refunds)} />
        </div>
        {isCurrent && s.projection !== null && s.spent > 0 && s.projection > s.budgetTotal && (
          <p className="rounded-2xl bg-destructive/10 px-3 py-2 text-sm text-destructive">
            On pace for {formatMoney(s.projection)} vs {formatMoney(s.budgetTotal)} budget
          </p>
        )}
      </section>

      {accounts.data!.length > 0 && (
        <Link href="/accounts" className="flex items-center gap-3 rounded-2xl bg-card p-4 shadow-sm" aria-label="Net worth">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted-foreground">Net worth</p>
            <p className={cn("text-2xl font-semibold tabular-nums", have - owe < 0 && "text-destructive")}>{formatMoney(have - owe)}</p>
          </div>
          <div className="text-right text-xs text-muted-foreground tabular-nums">
            <p>You have {formatMoney(have)}</p>
            <p>You owe {formatMoney(owe)}</p>
          </div>
        </Link>
      )}

      {upcoming.length > 0 && (
        <Link href="/subscriptions" className="flex flex-col gap-2 rounded-2xl bg-card p-4 shadow-sm">
          <div className="flex items-baseline justify-between">
            <h2 className="font-medium">Coming up</h2>
            <p className="text-xs text-muted-foreground">All subscriptions</p>
          </div>
          <ul className="flex flex-col gap-1.5">
            {upcoming.slice(0, 3).map((u) => {
              const d = daysBetween(today, u.nextDate);
              return (
                <li key={u.merchant + u.amount} className="flex items-center gap-2 text-sm">
                  <MerchantIcon name={u.merchant} size={28} />
                  <span className="min-w-0 flex-1 truncate">{u.merchant}</span>
                  <span className="text-xs text-muted-foreground">{d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`}</span>
                  <span className="w-16 text-right font-medium tabular-nums">{formatMoney(u.amount)}</span>
                </li>
              );
            })}
          </ul>
        </Link>
      )}

      {recent.length > 0 && (
        <section className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between">
            <h2 className="font-medium">Recent activity</h2>
            <Link href="/transactions" className="text-xs text-muted-foreground underline underline-offset-2">
              See all
            </Link>
          </div>
          <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
            {recent.map((t) => (
              <li key={t.id} className="flex items-center gap-3 p-3">
                <MerchantIcon name={t.merchant} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{t.merchant}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatShortDate(t.date)} · {t.type === "income" ? "Income" : (t.category_id && catName.get(t.category_id)) || "No category"}
                  </p>
                </div>
                <p className={cn("text-sm font-medium tabular-nums", t.type === "income" && "text-emerald-700 dark:text-emerald-400")}>
                  {t.type === "income" ? "+" : ""}
                  {formatMoney(t.amount)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {topPlaces.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-medium">Where it went</h2>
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
                    <div className="h-1.5 rounded-full bg-primary" style={{ width: `${(p.total / placesMax) * 100}%` }} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {s.spent === 0 ? (
        <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground shadow-sm">
          No spending in {month.label} yet.{" "}
          <Link href={`/?m=${shiftMonth(ym, -1)}`} className="underline underline-offset-2">
            See {monthInfo(shiftMonth(ym, -1)).label}
          </Link>
        </p>
      ) : (
        <section className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <h2 className="font-medium">Categories</h2>
              <p className="text-xs text-muted-foreground">
                {s.needsAttention ? `${s.needsAttention} need attention` : "All on track"}
              </p>
            </div>
            <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
              {s.rows.filter((r) => r.budget > 0 || r.spent > 0).map((r) => (
                <CategoryItem key={r.id ?? "unsorted"} row={r} progress={s.progress} showProjection={isCurrent} />
              ))}
            </ul>
          </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Last 6 months</h2>
        <SixMonthTrend months={trend} budgetTotal={s.budgetTotal} />
      </section>

      {cards.data!.map((c) => {
        const st = cardStatus(c, () => 0, today);
        return (
          <Link key={c.id} href="/card" className="flex items-center gap-3 rounded-2xl bg-card p-4 shadow-sm">
            <div className="flex-1">
              <p className="font-medium">{c.name}</p>
              <p className="text-xs text-muted-foreground">
                {formatMoney(c.current_balance)} owed
                {st.utilization && (
                  <>
                    {" · "}
                    <span className={cn(st.utilization.level === "high" && "font-medium text-destructive")}>
                      {Math.round(st.utilization.pct * 100)}% used ({st.utilization.level})
                    </span>
                  </>
                )}
                {st.nextClosing && ` · closes ${formatShortDate(st.nextClosing)}`}
              </p>
            </div>
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
          </Link>
        );
      })}

      {goals.data!.length > 0 && (
        <Link href="/goals" className="flex items-center gap-3 rounded-2xl bg-card p-4 shadow-sm">
          <div className="flex-1">
            <p className="font-medium">Savings goals</p>
            <ul className="mt-2 flex flex-col gap-2">
              {goals.data!.slice(0, 3).map((g) => {
                const pct = Math.min(100, (g.current_amount / g.target_amount) * 100);
                const behind = goalPlan(g, today).status === "behind";
                return (
                  <li key={g.id} className="flex items-center gap-2 text-xs">
                    <span className="w-24 shrink-0 truncate">{g.name}</span>
                    <div className="h-2 flex-1 rounded-full bg-muted" aria-hidden>
                      <div className={cn("h-2 rounded-full", behind ? "bg-destructive" : "bg-primary")} style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-9 text-right tabular-nums text-muted-foreground">{Math.round(pct)}%</span>
                  </li>
                );
              })}
            </ul>
          </div>
          <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
        </Link>
      )}
    </div>
  );
}

function Stat({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="min-w-0 rounded-2xl bg-muted px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("truncate text-lg font-semibold tabular-nums", danger && "text-destructive")}>{value}</p>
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
                over ? "bg-destructive/10 text-destructive" : r.pace === "at risk" ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
              )}
            >
              {PACE_LABEL[r.pace]}
            </span>
          </div>
          {r.budget > 0 && (
            // Bar = share of the budget used. Tick mark = share of the month gone.
            <div className="relative h-2 rounded-full bg-muted" aria-hidden>
              <div
                className={cn("h-2 rounded-full", over ? "bg-destructive" : r.pace === "at risk" ? "bg-amber-500" : "bg-emerald-600")}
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
              <span className={cn(over && "font-medium text-destructive")}>
                {over ? `${formatMoney(-r.left)} over` : `${formatMoney(r.left)} left`}
              </span>
            )}
          </div>
          {showProjection && r.budget > 0 && r.projection !== null && r.projection > r.budget && !over && (
            <p className="text-xs text-muted-foreground">On pace for {formatMoney(r.projection)}</p>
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
