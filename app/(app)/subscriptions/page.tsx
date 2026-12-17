import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import { formatShortDate, todayNY } from "@/lib/dates";
import { daysBetween } from "@/lib/card";
import { loadSubscriptions } from "@/lib/load-subscriptions";
import { cn } from "@/lib/utils";
import { PageHeader, Loading } from "@/components/page-header";
import { MerchantIcon } from "@/components/merchant-icon";

export default function SubscriptionsPage() {
  return (
    <>
      <PageHeader title="Subscriptions" back="/more" />
      <Suspense fallback={<Loading />}>
        <List />
      </Suspense>
    </>
  );
}

const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : Math.min(n % 10, 4) % 4]}`;

async function List() {
  const supabase = await createClient();
  const today = todayNY();
  const subs = await loadSubscriptions(supabase, today);
  const perMonth = subs.reduce((s, x) => s + x.perMonth, 0);

  if (subs.length === 0) {
    return (
      <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground shadow-sm">
        No repeating charges found yet. They show up once the same charge has hit 3 times.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-3xl bg-card p-5 shadow-sm">
        <p className="text-sm text-muted-foreground">You pay every month</p>
        <p className="text-4xl font-semibold tabular-nums">{formatMoney(perMonth)}</p>
        <p className="text-sm text-muted-foreground">{formatMoney(perMonth * 12)} a year across {subs.length} charges</p>
      </section>
      <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
        {subs.map((s) => {
          const d = daysBetween(today, s.nextDate);
          const day = Number(s.nextDate.slice(8));
          return (
            <li key={s.merchant + s.amount} className="flex items-center gap-3 p-3">
              <MerchantIcon name={s.merchant} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{s.merchant}</p>
                <p className="text-xs text-muted-foreground">
                  {s.cadence === "monthly" ? `Charged on the ${ordinal(day)} of each month` : `Charged ${s.cadence}`}
                  {" · next "}
                  <span className={cn(d <= 3 && "font-medium text-foreground")}>
                    {d < 0 ? `was due ${formatShortDate(s.nextDate)}` : d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days (${formatShortDate(s.nextDate)})`}
                  </span>
                </p>
                {s.priceUp && (
                  <p className="text-xs text-destructive">
                    Went up from {formatMoney(s.priceUp.from)} to {formatMoney(s.priceUp.to)}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-sm font-medium tabular-nums">{formatMoney(s.amount)}</p>
                <p className="text-xs text-muted-foreground tabular-nums">{formatMoney(s.perMonth)}/mo</p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
