import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import { addDays, formatDay, formatShortDate, todayNY } from "@/lib/dates";
import { cardStatus, onOrAfter, type CardStatus } from "@/lib/card";
import { cn } from "@/lib/utils";
import { Loading } from "@/components/page-header";
import { PayoffCalculator } from "./payoff-calculator";

// How your credit card works, with your own numbers. Explains; never
// recommends opening, closing or switching cards.
export default function CardPage() {
  return (
    <>
      <Link href="/more" className="-ml-1 mb-2 flex h-11 w-fit items-center gap-1 text-sm text-muted-foreground">
        <ChevronLeft className="size-4" aria-hidden /> More
      </Link>
      <Suspense fallback={<Loading />}>
        <Cards />
      </Suspense>
    </>
  );
}

async function Cards() {
  const supabase = await createClient();
  const today = todayNY();
  const [cards, payments] = await Promise.all([
    supabase.from("accounts").select("*").eq("type", "credit").order("created_at").order("name"),
    // Payments to the card show up on it as a transfer ("Payment Thank You").
    supabase.from("transactions").select("account_id, date, amount, type").eq("type", "transfer").order("date", { ascending: false }).limit(500),
  ]);
  if (cards.error) throw cards.error;
  if (payments.error) throw payments.error;

  if (cards.data.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No credit card yet. <Link href="/accounts/new" className="text-primary underline underline-offset-2">Add it in Accounts</Link>.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-10">
      {cards.data.map((c) => {
        const paymentsAfter = (date: string) =>
          payments.data.filter((p) => p.account_id === c.id && p.type === "transfer" && p.date > date && p.date <= today).reduce((s, p) => s + p.amount, 0);
        const st = cardStatus(c, paymentsAfter, today);
        return (
          <section key={c.id} className="flex flex-col gap-6">
            <header className="flex flex-col gap-1">
              <h1 className="screen-title">
                {c.name}
                {c.last4 && <span className="text-muted-foreground"> ···· {c.last4}</span>}
              </h1>
              {c.credit_limit && <p className="text-sm text-muted-foreground">Credit limit <span className="amount">{formatMoney(c.credit_limit)}</span></p>}
            </header>
            <div className="flex flex-col gap-3">
              <Utilization card={c} st={st} />
              <PayBeforeClose card={c} st={st} />
            </div>
            <Cycle card={c} st={st} today={today} />
            <PayoffCalculator balance={c.current_balance} />
          </section>
        );
      })}
      <HowItWorks />
    </div>
  );
}

type Card = { current_balance: number; credit_limit: number | null; statement_closing_day: number | null; payment_due_day: number | null };

function Utilization({ card, st }: { card: Card; st: CardStatus }) {
  const u = st.utilization;
  const high = u?.level === "high";
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm text-muted-foreground">Owed now</p>
        <p className="text-4xl font-semibold tabular-nums">{formatMoney(card.current_balance)}</p>
      </div>
      {u ? (
        <div>
          {/* Marks at 10% and 30% so you can see where you are. */}
          <div className="relative h-2.5 rounded-full bg-muted" aria-hidden>
            <div className={cn("h-2.5 rounded-full", high ? "bg-warning-bar" : "bg-foreground")} style={{ width: `${Math.min(100, u.pct * 100)}%` }} />
            <div className="absolute -top-1 left-[10%] h-4.5 w-px bg-foreground/50" />
            <div className="absolute -top-1 left-[30%] h-4.5 w-px bg-foreground/50" />
          </div>
          <div className="relative mt-2 h-4 text-xs text-muted-foreground">
            <span className="absolute left-[10%] -translate-x-1/2">10%</span>
            <span className="absolute left-[30%] -translate-x-1/2">30%</span>
            <span className={cn("absolute right-0 font-semibold", high && "text-warning")}>{Math.round(u.pct * 100)}% used</span>
          </div>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Add the card&apos;s credit limit in Accounts to see utilization.</p>
      )}
    </div>
  );
}

// Pay before the statement closes: the balance on that day is what gets reported.
function PayBeforeClose({ card, st }: { card: Card; st: CardStatus }) {
  const u = st.utilization;
  if (!u || u.level === "good" || !st.nextClosing || !card.credit_limit) return null;
  const by = formatDay(addDays(st.nextClosing, -1));
  // 29% leaves room under the 30% line (the same amount Home shows).
  const to29 = Math.ceil(Math.round((card.current_balance - 0.29 * card.credit_limit) * 100) / 100);
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-warning-bg p-4 text-warning">
      {u.level === "high" ? (
        <>
          <p className="text-[15px] font-semibold">Pay {formatMoney(to29)} by {by} to report 29%</p>
          <p className="text-sm">Pay {formatMoney(st.payTo10)} to report under 10%, the level that helps a new credit file most.</p>
        </>
      ) : (
        <p className="text-[15px] font-semibold">Pay {formatMoney(st.payTo10)} by {by} to report under 10%</p>
      )}
    </div>
  );
}

function Cycle({ card, st, today }: { card: Card; st: CardStatus; today: string }) {
  const s = st.statement;
  // A paid statement's due date is history: show the next one.
  const due = s && s.left > 0 && s.due ? s.due : card.payment_due_day ? onOrAfter(today, card.payment_due_day) : null;
  const late = Boolean(s && s.left > 0 && s.daysToDue !== null && s.daysToDue < 0);
  const rows: { label: string; value: string; late?: boolean }[] = [];
  if (st.nextClosing) rows.push({ label: "Statement closes", value: formatDay(st.nextClosing) });
  if (due) rows.push({ label: "Payment due", value: formatDay(due), late });
  if (s) {
    rows.push({ label: `Last statement (${formatShortDate(s.date)})`, value: formatMoney(s.balance) });
    rows.push({ label: "Left to pay", value: s.left === 0 ? "Paid in full" : formatMoney(s.left), late });
  }
  return (
    <div className="flex flex-col gap-2">
      <h2 className="section-label">This cycle</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Add the closing and due days in Accounts to see your dates.</p>
      ) : (
        <dl className="flex flex-col divide-y rounded-2xl bg-card px-4">
          {rows.map((r) => (
            <div key={r.label} className="flex justify-between gap-3 py-3 text-[15px]">
              <dt>{r.label}</dt>
              <dd className={cn("amount", r.late && "text-destructive")}>{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {st.missingStatement && (
        <p className="text-xs text-muted-foreground">
          Your statement from {formatShortDate(st.missingStatement)} isn&apos;t in the app yet.{" "}
          <Link href="/import" className="text-primary underline underline-offset-2">Import its PDF</Link> to see what&apos;s due.
        </p>
      )}
    </div>
  );
}

function HowItWorks() {
  return (
    <details className="text-sm text-muted-foreground">
      <summary className="flex min-h-11 cursor-pointer list-none items-center text-primary [&::-webkit-details-marker]:hidden">How closing and due dates work</summary>
      <div className="flex flex-col gap-2 pb-2">
        <p><span className="font-medium text-foreground">Closing date:</span> the bank adds up everything you owe and makes your statement. That total is usually what gets reported for your credit score. Under 30% of your limit is fine; under 10% is best.</p>
        <p><span className="font-medium text-foreground">Due date:</span> about 3–4 weeks later. Paying the full statement balance by then means no interest on those purchases. Paying only the minimum leaves the rest to collect interest.</p>
        <p>
          Money Coach explains how your card works. It doesn&apos;t recommend opening, closing or switching cards or any other financial product. To track your score and a card you&apos;re aiming for, see{" "}
          <Link href="/credit" className="underline underline-offset-2">Credit goals</Link>.
        </p>
      </div>
    </details>
  );
}
