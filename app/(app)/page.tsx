import { Suspense } from "react";
import Link from "next/link";
import { ChevronRight, CircleAlert, User } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import { addDays, formatDay, formatLongDay, todayNY } from "@/lib/dates";
import { billsDue, isOther, monthInfo, safeToSpend, shiftMonth, summarizeMonth, topStore, type CategoryRow } from "@/lib/budget";
import { lastFullMonths } from "@/lib/budget-suggest";
import { cardStatus } from "@/lib/card";
import { loadSubscriptions } from "@/lib/load-subscriptions";
import { loadPayHistory } from "@/lib/load-pay-history";
import { cn } from "@/lib/utils";
import { splitOverBudget } from "@/lib/budget-suggest";
import { setBudget } from "./categories/actions";
import { buttonVariants } from "@/components/ui/button";
import { homeSteps, nextPaycheck } from "@/lib/next-steps";
import { CardRemindersCallout } from "@/components/card-reminders-callout";
import { BankStatus } from "@/components/bank-status";
import { listConnections } from "@/lib/bank-sync";
import { plaidConfigured } from "@/lib/plaid";
import { AutoSync } from "./bank/bank-client";
import { RemindButton } from "./remind-button";

export default function HomePage() {
  return (
    <>
      <AutoSync />
      <Suspense fallback={<HomeSkeleton />}>
        <Home />
      </Suspense>
    </>
  );
}

// Same blocks, sizes and order as Home, so nothing jumps when the numbers arrive.
function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" data-skeleton>
      <span className="sr-only">Loading…</span>
      <div className="flex h-11 items-center">
        <div className="h-4 w-36 rounded bg-border" />
      </div>
      <div className="flex flex-col gap-2">
        <div className="h-6 w-44 rounded bg-border" />
        <div className="h-15 w-60 rounded-xl bg-border" />
        <div className="h-[22px] w-72 rounded bg-border" />
        <div className="mt-2 h-1.5 rounded-full bg-border" />
        <div className="h-4 rounded bg-border" />
      </div>
      <div className="h-32 rounded-2xl bg-card" />
      <div className="h-13 rounded-2xl bg-card" />
      <div className="h-48 rounded-2xl bg-card" />
    </div>
  );
}

// Digits drop in one after another (the last one ends before 400ms). The whole
// number is in the HTML from the start, and screen readers get it in one piece.
function PopNumber({ text }: { text: string }) {
  const step = Math.min(40, 200 / Math.max(1, text.length - 1));
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {[...text].map((char, i) => (
          <span key={i} className="inline-block animate-pop" style={{ animationDelay: `${i * step}ms` }}>
            {char}
          </span>
        ))}
      </span>
    </>
  );
}

async function Home() {
  // createClient() first: it marks the page as per-request, which Next
  // requires before reading the clock (todayNY).
  const supabase = await createClient();
  const today = todayNY();
  const ym = today.slice(0, 7);
  const month = monthInfo(ym);

  const [categories, txs, accounts, payments, paychecks, review] = await Promise.all([
    supabase.from("categories").select("id, name, monthly_budget").order("sort_order"),
    supabase
      .from("transactions")
      .select("id, date, merchant, amount, type, category_id, is_recurring, accounts(type), splits:transaction_splits(category_id, amount)")
      // Earlier months are only for "over budget 3 months in a row".
      .gte("date", shiftMonth(ym, -5) + "-01")
      .lt("date", month.nextStart)
      .neq("type", "transfer")
      .limit(5000),
    supabase.from("accounts").select("*").order("created_at").order("name"),
    supabase.from("scheduled_payments").select("name, amount, next_due_date"),
    loadPayHistory(supabase),
    supabase.from("transactions").select("merchant", { count: "exact" }).eq("needs_review", true).order("date", { ascending: false }).limit(20),
  ]);
  for (const r of [categories, txs, accounts, payments, review]) if (r.error) throw r.error;

  const cards = accounts.data!.filter((a) => a.type === "credit");
  // Net worth: what's in your accounts minus what you owe on cards.
  const have = accounts.data!.filter((a) => a.type !== "credit").reduce((sum, a) => sum + a.current_balance, 0);
  const owe = cards.reduce((sum, a) => sum + Math.max(0, a.current_balance), 0);

  const all = txs.data!.map((t) => ({ ...t, account_type: t.accounts?.type ?? "" }));
  const s = summarizeMonth({ ym, today, categories: categories.data!, transactions: all.filter((t) => t.date >= month.start) });
  const { bills: lowBills, others: alwaysOver } = splitOverBudget(categories.data!, all, today);
  const subs = await loadSubscriptions(supabase, today);
  const userId = (await supabase.auth.getClaims()).data?.claims.sub;
  const connections = plaidConfigured() && userId ? await listConnections(userId) : [];
  // Today counts as a day you can still spend.
  const daysLeft = month.days - Number(today.slice(8, 10)) + 1;
  // Bills in the next 14 days (about one paycheck): the calendar's plus subscriptions not already on it.
  const bills = billsDue(addDays(today, -3), addDays(today, 14), payments.data!, subs).reduce((sum, b) => sum + b.amount, 0);
  // Only with a bank account to compare against.
  const hasCash = accounts.data!.some((a) => a.type !== "credit");
  const spendable = hasCash ? safeToSpend(s, have, owe, bills) : null;
  // Without a bank account there's no cash to check: this month's income minus spending.
  const safe = spendable ? spendable.safe : s.left;
  const budgetUsedUp = spendable?.budgetLeft === 0 && spendable.available > 0;
  const payday = nextPaycheck(paychecks, today);
  const closings = cards.map((c) => ({ ...c, nextClosing: cardStatus(c, () => 0, today).nextClosing }));
  const steps = homeSteps({
    today,
    safe,
    atRisk: s.rows.some((r) => r.pace === "over" || r.pace === "at risk"),
    paychecks,
    cards: closings,
  });
  // "Remind me" goes two days before the card in the callout closes.
  const cardStep = closings.find((c) => c.nextClosing && steps.some((step) => step.includes(c.name)));
  const remindOn = cardStep ? addDays(cardStep.nextClosing!, -2) : null;

  const upcoming = billsDue(today, addDays(today, 45), payments.data!, subs).slice(0, 3);
  const budgets = s.rows.filter((r) => r.budget > 0);
  const worstFirst = [...budgets].sort((a, b) => Number(isWarning(b)) - Number(isWarning(a)));
  // "Other" says nothing, so the callout names its biggest store, or leaves it out.
  const other = alwaysOver.find((c) => isOther(c.name));
  const otherStore = other ? topStore(all.filter((t) => lastFullMonths(today).includes(t.date.slice(0, 7))), other.id) : null;
  const repeats = alwaysOver.filter((c) => c !== other || otherStore);
  const reviewNames = [...new Set(review.data!.map((t) => t.merchant))].slice(0, 3).join(", ");

  return (
    <div className="flex animate-fade-in flex-col gap-6">
      <header className="flex items-center justify-between">
        <h1 className="sr-only">Home</h1>
        <p className="text-sm text-muted-foreground">{formatLongDay(today)}</p>
        <Link href="/settings" aria-label="Settings" className="-mr-3 flex size-11 items-center justify-center">
          <User className="size-5" aria-hidden />
        </Link>
      </header>

      <section aria-label="Safe to spend" className="flex flex-col gap-2">
        <p className="text-muted-foreground">{!hasCash ? "Left this month" : safe < 0 ? "You're short for your card and bills" : "Safe to spend this month"}</p>
        <p className={cn("text-[60px] leading-none font-semibold tracking-tight tabular-nums", safe < 0 && "text-warning")}>
          <PopNumber text={formatMoney(Math.abs(safe))} />
        </p>
        <BankStatus connections={connections} />
        <p className="text-[15px]">
          {safe > 0 && `${formatMoney(safe / daysLeft)} a day for ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`}
          {safe > 0 && payday && " · "}
          {payday && `${safe > 0 ? "payday" : "Payday"} around ${formatDay(payday.date)}`}
        </p>
        {hasCash && (
          <div className="mt-2 flex flex-col gap-2">
            {/* Filled part = cash already spoken for by the card and bills. */}
            <div className="h-1.5 rounded-full bg-border" aria-hidden>
              <div className="h-1.5 rounded-full bg-foreground" style={{ width: `${have > 0 ? Math.min(100, ((owe + bills) / have) * 100) : 100}%` }} />
            </div>
            <p className="amount flex justify-between text-xs text-muted-foreground">
              <span>Cash {formatMoney(have)}</span>
              <span>Card −{formatMoney(owe)}</span>
              <span>14-day bills −{formatMoney(bills)}</span>
            </p>
            {budgetUsedUp ? (
              <p className="text-xs text-muted-foreground">This month&apos;s spending has reached your total budget.</p>
            ) : (
              safe < (spendable?.available ?? safe) && <p className="text-xs text-muted-foreground">Limited by what&apos;s left in this month&apos;s budgets.</p>
            )}
          </div>
        )}
      </section>

      <CardRemindersCallout accounts={accounts.data!} />

      {(steps.length > 0 || lowBills.length > 0 || repeats.length > 0) && (
        <section aria-label="Next steps" className="flex gap-3 rounded-2xl bg-warning-bg p-4 text-warning">
          <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div className="flex min-w-0 flex-col gap-2 text-sm">
            {steps.map((step, i) => (
              <p key={step} className={cn(i === 0 && "text-[15px] font-semibold")}>{step}</p>
            ))}
            {lowBills.map((c) => (
              <form key={c.id} action={setBudget} className="flex flex-col items-start gap-2">
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="amount" value={c.suggested} />
                <p>Your {c.name} bill is higher than its budget.</p>
                <button type="submit" className={buttonVariants({ variant: "outline", className: "h-11 px-4" })}>
                  Set budget to {formatMoney(c.suggested)}
                </button>
              </form>
            ))}
            {otherStore && (
              <Link href={`/categories/other?store=${encodeURIComponent(otherStore.merchant)}`} className="underline underline-offset-2">
                In Other, the most went to {otherStore.merchant}. Give it a category.
              </Link>
            )}
            {repeats.length > 0 && (
              <Link href="/categories" className="underline underline-offset-2">
                Over budget 3 months in a row: {repeats.map((c) => c.name).join(", ")}. Adjust budgets.
              </Link>
            )}
            {cardStep && remindOn && remindOn > today && <RemindButton title={steps.find((step) => step.includes(cardStep.name))!} date={remindOn} />}
          </div>
        </section>
      )}

      {review.count! > 0 && (
        <Link href="/review" className="flex min-h-13 items-center gap-3 rounded-2xl bg-card px-4 py-3">
          <span className="flex size-7 items-center justify-center rounded-lg bg-foreground text-sm text-background">{review.count}</span>
          <span className="text-[15px]">To review</span>
          <span className="min-w-0 flex-1 truncate text-right text-sm text-muted-foreground">{reviewNames}</span>
          <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
        </Link>
      )}

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="section-label">Coming up</h2>
          <Link href="/calendar" className="-my-3 flex h-11 items-center text-sm text-primary">
            Calendar
          </Link>
        </div>
        <ul className="flex flex-col divide-y rounded-2xl bg-card px-4">
          {upcoming.map((b) => (
            <li key={b.name + b.date + b.amount} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px]">{b.name}</p>
                <p className={cn("text-xs text-muted-foreground", b.date < today && "text-destructive")}>
                  {formatDay(b.date)}
                  {b.date < today && " · overdue"}
                </p>
              </div>
              <p className="amount text-[15px]">{formatMoney(b.amount)}</p>
            </li>
          ))}
          {upcoming.length === 0 && <li className="py-3 text-sm text-muted-foreground">Nothing in the next 45 days. Add a bill in Calendar.</li>}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="section-label">Budgets · {Math.round(s.progress * 100)}% of month gone</h2>
        <ul className="flex flex-col divide-y rounded-2xl bg-card px-4">
          {worstFirst.slice(0, 5).map((r) => (
            <BudgetRow key={r.id ?? "unsorted"} row={r} />
          ))}
          <li>
            <Link href="/insights" className="flex h-11 items-center text-sm text-primary">
              {budgets.length > 0 ? `See all ${budgets.length} budgets` : "See this month"}
            </Link>
          </li>
        </ul>
      </section>

      {accounts.data!.length > 0 && (
        <Link href="/accounts" className="flex items-center justify-between rounded-2xl bg-card px-4 py-4">
          <span className="text-[15px] text-muted-foreground">Accounts minus card debt</span>
          <span className={cn("amount", have - owe < 0 && "text-warning")}>{formatMoney(have - owe)}</span>
        </Link>
      )}
    </div>
  );
}

const isUsedUp = (r: CategoryRow) => r.left === 0 && r.spent > 0;
const isWarning = (r: CategoryRow) => !isUsedUp(r) && (r.pace === "over" || r.pace === "at risk");

function BudgetRow({ row: r }: { row: CategoryRow }) {
  const usedUp = isUsedUp(r);
  const whole = (n: number) => formatMoney(Math.round(n)).replace(/\.00$/, "");
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="min-w-0 truncate text-[15px]">{r.name}</p>
        <p className={cn("amount shrink-0 text-sm", isWarning(r) && "text-warning", usedUp && "text-muted-foreground")}>
          {/* Cents over must not read "$0 over". */}
          {r.left < 0 ? `${r.left > -1 ? formatMoney(-r.left) : whole(-r.left)} over` : `${whole(r.left)} left`}
          {isWarning(r) && r.pace === "at risk" && " · at risk"}
          {usedUp && " · all used"}
        </p>
      </div>
      <div className="h-1.5 rounded-full bg-muted" aria-hidden>
        <div
          className={cn("h-1.5 rounded-full", isWarning(r) ? "bg-warning-bar" : usedUp ? "bg-muted-foreground/50" : "bg-foreground")}
          style={{ width: `${Math.min(100, r.usedPct * 100)}%` }}
        />
      </div>
    </li>
  );
}
