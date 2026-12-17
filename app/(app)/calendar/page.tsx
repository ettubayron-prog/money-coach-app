import { ConfirmButton } from "@/components/confirm-button";
import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import { formatShortDate, todayNY } from "@/lib/dates";
import { monthInfo, shiftMonth } from "@/lib/budget";
import { eventsBetween, type CalendarEvent } from "@/lib/schedule";
import { loadSubscriptions } from "@/lib/load-subscriptions";
import { cn } from "@/lib/utils";
import { Loading } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { deletePayment, markPaid } from "./actions";
import { PaymentForm } from "./payment-form";

export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <Suspense fallback={<Loading />}>
      <Calendar searchParams={searchParams} />
    </Suspense>
  );
}

const KIND_LABEL = { subscription: "Subscription (expected)", payment: "Payment", closing: "Card closes", due: "Card due" } as const;

async function Calendar({ searchParams }: { searchParams: PageProps<"/calendar">["searchParams"] }) {
  const m = (await searchParams).m;
  const supabase = await createClient();
  const today = todayNY();
  const ym = typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : today.slice(0, 7);
  const month = monthInfo(ym);
  const end = shiftMonth(ym, 1) + "-01";

  const [subs, payments, accounts] = await Promise.all([
    loadSubscriptions(supabase, today),
    supabase.from("scheduled_payments").select("*").order("next_due_date"),
    supabase.from("accounts").select("id, name, type, current_balance, statement_closing_day, payment_due_day").order("created_at").order("name"),
  ]);
  if (payments.error) throw payments.error;
  if (accounts.error) throw accounts.error;

  const cards = accounts.data.filter((a) => a.type === "credit");
  const lastDay = `${ym}-${String(month.days).padStart(2, "0")}`;
  // Each subscription's next expected charge, unless the same amount is already a scheduled payment.
  const expected: CalendarEvent[] = subs
    .filter((s) => s.nextDate >= today && s.nextDate >= month.start && s.nextDate < end && !payments.data.some((p) => Math.abs(p.amount - s.amount) < 1))
    .map((s) => ({ date: s.nextDate, kind: "subscription", title: s.merchant, amount: s.amount, sourceId: s.merchant + s.amount }));
  const events = [...eventsBetween(month.start, lastDay, payments.data, cards).filter((e) => e.date < end), ...expected].sort((a, b) => a.date.localeCompare(b.date));
  const byDay = new Map<string, CalendarEvent[]>();
  for (const e of events) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);

  // Monday-first grid: blank cells before the 1st.
  const firstWeekday = (new Date(`${month.start}T00:00:00Z`).getUTCDay() + 6) % 7;
  const cells = [...Array(firstWeekday).fill(null), ...Array.from({ length: month.days }, (_, i) => i + 1)];

  const accountName = (id: string | null) => accounts.data.find((a) => a.id === id);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center gap-1">
        <Link href={`/calendar?m=${shiftMonth(ym, -1)}`} aria-label="Previous month" className="-ml-2 p-2 text-muted-foreground">
          <ChevronLeft className="size-5" />
        </Link>
        <h1 className="flex-1 text-2xl font-semibold">{month.label}</h1>
        <Link href={`/calendar?m=${shiftMonth(ym, 1)}`} aria-label="Next month" className="p-2 text-muted-foreground">
          <ChevronRight className="size-5" />
        </Link>
      </header>

      <div className="grid grid-cols-7 gap-1 text-center text-xs" role="grid" aria-label={`${month.label} calendar`}>
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <div key={i} className="py-1 text-muted-foreground" aria-hidden>
            {d}
          </div>
        ))}
        {cells.map((day, i) => {
          if (!day) return <div key={`b${i}`} />;
          const date = `${ym}-${String(day).padStart(2, "0")}`;
          const evs = byDay.get(date) ?? [];
          return (
            <div
              key={date}
              className={cn(
                "flex aspect-square flex-col items-center justify-center gap-0.5 rounded-lg",
                date === today && "bg-foreground text-background",
                evs.length > 0 && date !== today && "bg-muted"
              )}
              aria-label={`${formatShortDate(date)}${evs.length ? `: ${evs.map((e) => e.title).join(", ")}` : ""}`}
            >
              <span className="tabular-nums">{day}</span>
              <span className="flex h-1.5 gap-0.5" aria-hidden>
                {evs.slice(0, 3).map((e, j) => (
                  <span key={j} className={cn("size-1.5 rounded-full", e.kind === "due" ? "bg-destructive" : e.kind === "closing" ? "bg-current opacity-40" : "bg-current")} />
                ))}
              </span>
            </div>
          );
        })}
      </div>
      <p className="-mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-foreground" /> Payment</span>
        <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-foreground/40" /> Card closes</span>
        <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-destructive" /> Card due</span>
      </p>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">This month</h2>
        {events.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing scheduled.</p>
        ) : (
          <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
            {events.map((e, i) => {
              const p = e.kind === "payment" ? payments.data.find((x) => x.id === e.sourceId) : undefined;
              const acct = p ? accountName(p.account_id) : undefined;
              // A payment that the account's balance can't cover gets a warning.
              const short = p && acct && acct.type !== "credit" && acct.current_balance < p.amount;
              const isNext = p && p.next_due_date === e.date;
              return (
                <li key={`${e.date}-${e.sourceId}-${i}`} className="flex items-center gap-3 p-3">
                  <div className="w-12 shrink-0 text-xs text-muted-foreground tabular-nums">{formatShortDate(e.date)}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{e.title}</p>
                    <p className={cn("text-xs", e.date < today && isNext ? "text-destructive" : "text-muted-foreground")}>
                      {KIND_LABEL[e.kind]}
                      {acct && ` · from ${acct.name}`}
                      {e.date < today && isNext && " · not marked paid"}
                      {short && <span className="text-destructive"> · balance {formatMoney(acct.current_balance)} won&apos;t cover it</span>}
                    </p>
                  </div>
                  {e.amount !== null && <p className="text-sm font-medium tabular-nums">{formatMoney(e.amount)}</p>}
                  {isNext && (
                    <div className="flex">
                      <form action={markPaid}>
                        <input type="hidden" name="id" value={p.id} />
                        <Button type="submit" variant="outline" size="sm" aria-label={`Mark ${p.name} paid`}>Paid</Button>
                      </form>
                      <form action={deletePayment}>
                        <input type="hidden" name="id" value={p.id} />
                        <ConfirmButton message={`Delete ${p.name}?`} variant="ghost" size="sm" aria-label={`Delete ${p.name}`}>✕</ConfirmButton>
                      </form>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <PaymentForm accounts={accounts.data.map((a) => ({ id: a.id, name: a.name }))} today={today} />
    </div>
  );
}
