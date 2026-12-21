import { ConfirmButton } from "@/components/confirm-button";
import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import { addDays, formatDay, formatShortDate, todayNY } from "@/lib/dates";
import { monthInfo, shiftMonth, isSameBill } from "@/lib/budget";
import { eventsBetween, type CalendarEvent } from "@/lib/schedule";
import { nextPaycheck } from "@/lib/next-steps";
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

type Kind = "in" | "bill" | "closing";
type Item = { key: string; date: string; kind: Kind; title: string; note: string; amount: number | null; overdue?: boolean };

const BAR: Record<Kind, string> = { in: "bg-positive", bill: "bg-foreground", closing: "bg-warning-bar" };

async function Calendar({ searchParams }: { searchParams: PageProps<"/calendar">["searchParams"] }) {
  const m = (await searchParams).m;
  const supabase = await createClient();
  const today = todayNY();
  const ym = typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : today.slice(0, 7);
  const month = monthInfo(ym);
  const lastDay = `${ym}-${String(month.days).padStart(2, "0")}`;
  const horizon = addDays(today, 14);

  const [subs, payments, accounts, paychecks] = await Promise.all([
    loadSubscriptions(supabase, today),
    supabase.from("scheduled_payments").select("*").order("next_due_date"),
    supabase.from("accounts").select("id, name, type, current_balance, credit_limit, statement_closing_day, payment_due_day").order("created_at").order("name"),
    supabase.from("paychecks").select("pay_date, net_amount").order("pay_date", { ascending: false }).limit(60),
  ]);
  for (const r of [payments, accounts, paychecks]) if (r.error) throw r.error;

  const cards = accounts.data!.filter((a) => a.type === "credit");
  const next = nextPaycheck(paychecks.data!, today);

  const toItem = (e: CalendarEvent): Item => {
    const key = `${e.kind}-${e.sourceId}-${e.date}`;
    if (e.kind === "closing") {
      const card = cards.find((c) => c.id === e.sourceId)!;
      // Same 29% target as Home and the card screen.
      const pay = card.credit_limit ? Math.ceil(Math.round((card.current_balance - 0.29 * card.credit_limit) * 100) / 100) : 0;
      const high = card.credit_limit ? card.current_balance / card.credit_limit > 0.3 : false;
      return { key, date: e.date, kind: "closing", title: e.title, note: high ? `Pay ${formatMoney(pay)} before to report 29%` : "Balance gets reported", amount: card.current_balance };
    }
    if (e.kind === "payment") {
      const p = payments.data!.find((x) => x.id === e.sourceId)!;
      const account = accounts.data!.find((a) => a.id === p.account_id);
      const short = account && account.type !== "credit" && account.current_balance < p.amount;
      const note = [p.frequency === "once" ? "Once" : p.frequency === "yearly" ? "Yearly" : "Monthly", account && `from ${account.name}`, short && "balance won't cover it"];
      return { key, date: e.date, kind: "bill", title: e.title, note: note.filter(Boolean).join(" · "), amount: e.amount };
    }
    return { key, date: e.date, kind: "bill", title: e.title, note: e.kind === "due" ? "Card payment due" : "Subscription (expected)", amount: e.amount };
  };

  // Everything from `from` to `to`: payments, card dates, subscriptions and paychecks.
  const between = (from: string, to: string): Item[] => {
    // A subscription that is already a scheduled payment shows once.
    const expected: CalendarEvent[] = subs
      .filter((s) => s.nextDate >= today && s.nextDate >= from && s.nextDate <= to && !payments.data!.some((p) => isSameBill(p, s)))
      .map((s) => ({ date: s.nextDate, kind: "subscription", title: s.merchant, amount: s.amount, sourceId: s.merchant + s.amount }));
    const money: Item[] = paychecks
      .data!.filter((p) => p.pay_date >= from && p.pay_date <= to)
      .map((p, i) => ({ key: `pay-${p.pay_date}-${i}`, date: p.pay_date, kind: "in", title: "Paycheck", note: "Deposited", amount: p.net_amount }));
    if (next && next.date >= from && next.date <= to)
      money.push({ key: "next-pay", date: next.date, kind: "in", title: "Paycheck", note: "Estimated from your last 4", amount: next.amount });
    return [...eventsBetween(from, to, payments.data!, cards).map(toItem), ...expected.map(toItem), ...money].sort((a, b) => a.date.localeCompare(b.date));
  };

  const byDay = new Map<string, Item[]>();
  for (const e of between(month.start, lastDay)) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);

  // Not marked paid yet, then the next two weeks.
  const late: Item[] = payments.data!
    .filter((p) => p.next_due_date < today)
    .map((p) => ({ key: `late-${p.id}`, date: p.next_due_date, kind: "bill", title: p.name, note: "Overdue · not marked paid", amount: p.amount, overdue: true }));
  const soon = [...late, ...between(today, horizon)];

  // Monday-first grid: blank cells before the 1st.
  const firstWeekday = (new Date(`${month.start}T00:00:00Z`).getUTCDay() + 6) % 7;
  const cells = [...Array(firstWeekday).fill(null), ...Array.from({ length: month.days }, (_, i) => i + 1)];

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center">
        <h1 className="screen-title flex-1">{ym.slice(0, 4) === today.slice(0, 4) ? month.label.split(" ")[0] : month.label}</h1>
        <Link href={`/calendar?m=${shiftMonth(ym, -1)}`} aria-label="Previous month" className="flex size-11 items-center justify-center">
          <ChevronLeft className="size-5" />
        </Link>
        <Link href={`/calendar?m=${shiftMonth(ym, 1)}`} aria-label="Next month" className="-mr-3 flex size-11 items-center justify-center">
          <ChevronRight className="size-5" />
        </Link>
      </header>

      <div className="grid grid-cols-7 gap-y-1 rounded-2xl bg-card p-3 text-center" role="group" aria-label={`${month.label} calendar`}>
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <div key={i} className="py-1 text-xs font-medium text-muted-foreground" aria-hidden>
            {d}
          </div>
        ))}
        {cells.map((day, i) => {
          if (!day) return <div key={`b${i}`} />;
          const date = `${ym}-${String(day).padStart(2, "0")}`;
          const evs = byDay.get(date) ?? [];
          const kinds = [...new Set(evs.map((e) => e.kind))];
          return (
            <div
              key={date}
              className={cn("flex h-12 flex-col items-center gap-1 rounded-xl pt-2", date === today ? "bg-foreground text-background" : date < today && "text-muted-foreground")}
              aria-label={`${formatShortDate(date)}${evs.length ? `: ${evs.map((e) => e.title).join(", ")}` : ""}`}
              role="img"
            >
              <span className="amount text-sm">{day}</span>
              <span className="flex gap-0.5" aria-hidden>
                {kinds.map((k) => (
                  <span key={k} className={cn("h-1 rounded-full", kinds.length > 1 ? "w-2.5" : "w-5", date === today && k === "bill" ? "bg-background" : BAR[k])} />
                ))}
              </span>
            </div>
          );
        })}
      </div>

      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {(["in", "bill", "closing"] as const).map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={cn("h-1 w-4 rounded-full", BAR[k])} /> {k === "in" ? "Money in" : k === "bill" ? "Bill" : "Card closes"}
          </span>
        ))}
      </p>

      <section className="mt-2 flex flex-col gap-2">
        <h2 className="section-label">Next 2 weeks</h2>
        {soon.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing scheduled.</p>
        ) : (
          <ul className="flex flex-col divide-y rounded-2xl bg-card px-4">
            {soon.map((e) => (
              <li key={e.key} className="flex items-center gap-3 py-3">
                <div className="w-9 shrink-0 text-center">
                  <p className="text-[11px] text-muted-foreground uppercase">{e.overdue ? formatShortDate(e.date).split(" ")[0] : formatDay(e.date).split(",")[0]}</p>
                  <p className="text-lg leading-tight">{Number(e.date.slice(8))}</p>
                </div>
                <span className={cn("w-1 self-stretch rounded-full", BAR[e.kind])} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px]">{e.title}</p>
                  <p className={cn("text-xs text-muted-foreground", e.overdue && "text-destructive")}>{e.note}</p>
                </div>
                {e.amount !== null && (
                  <p className={cn("amount text-[15px]", e.kind === "in" && "text-positive")}>
                    {e.kind === "in" ? "+" : ""}
                    {formatMoney(e.amount)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {payments.data!.length > 0 && (
        <details>
          <summary className="flex h-11 cursor-pointer list-none items-center text-sm text-primary [&::-webkit-details-marker]:hidden">
            Mark paid or delete ({payments.data!.length})
          </summary>
          <ul className="flex flex-col divide-y rounded-2xl bg-card px-4">
            {payments.data!.map((p) => (
              <li key={p.id} className="flex items-center gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px]">{p.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDay(p.next_due_date)} · <span className="amount">{formatMoney(p.amount)}</span>
                  </p>
                </div>
                <form action={markPaid}>
                  <input type="hidden" name="id" value={p.id} />
                  <Button type="submit" variant="outline" className="h-11" aria-label={`Mark ${p.name} paid`}>Paid</Button>
                </form>
                <form action={deletePayment}>
                  <input type="hidden" name="id" value={p.id} />
                  <ConfirmButton message={`Delete ${p.name}?`} variant="ghost" className="size-11" aria-label={`Delete ${p.name}`}>✕</ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
        </details>
      )}
      {cards.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Card dates come from Accounts. <Link href="/card" className="underline underline-offset-2">What closing and due dates mean</Link>.
        </p>
      )}

      <PaymentForm accounts={accounts.data!.map((a) => ({ id: a.id, name: a.name }))} today={today} />
    </div>
  );
}
