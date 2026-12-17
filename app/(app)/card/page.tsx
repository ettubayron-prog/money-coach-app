import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import { formatShortDate, todayNY } from "@/lib/dates";
import { cardStatus, type CardStatus } from "@/lib/card";
import { cn } from "@/lib/utils";
import { PageHeader, Loading } from "@/components/page-header";
import { PayoffCalculator } from "./payoff-calculator";

// How your credit card works, with your own numbers. Explains; never
// recommends opening, closing or switching cards.
export default function CardPage() {
  return (
    <>
      <PageHeader title="Credit card" back="/more" />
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
        No credit card yet. <Link href="/accounts/new" className="underline underline-offset-2">Add it in Accounts</Link>.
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
          <section key={c.id} className="flex flex-col gap-4">
            <h2 className="font-medium">
              {c.name}
              {c.last4 && <span className="text-muted-foreground"> ···· {c.last4}</span>}
            </h2>
            <Utilization card={c} st={st} />
            <Statement st={st} />
            <Dates card={c} st={st} />
            <PayoffCalculator balance={c.current_balance} />
          </section>
        );
      })}
      <p className="text-xs text-muted-foreground">
        Money Coach explains how your card works. It doesn&apos;t recommend opening, closing or switching cards or any other
        financial product. To track your score and a card you&apos;re aiming for, see{" "}
        <Link href="/credit" className="underline underline-offset-2">Credit goals</Link>.
      </p>
    </div>
  );
}

type Card = { current_balance: number; credit_limit: number | null; statement_closing_day: number | null; payment_due_day: number | null };

function Utilization({ card, st }: { card: Card; st: CardStatus }) {
  const u = st.utilization;
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-card shadow-sm p-4">
      <div className="flex items-baseline justify-between">
        <p className="text-sm text-muted-foreground">Owed right now</p>
        <p className="text-lg font-semibold tabular-nums">{formatMoney(card.current_balance)}</p>
      </div>
      {u ? (
        <>
          {/* Marks at 10% and 30% so you can see where you are. */}
          <div className="relative h-2 rounded-full bg-muted" aria-hidden>
            <div className={cn("h-2 rounded-full", u.level === "high" ? "bg-destructive" : "bg-foreground/70")} style={{ width: `${Math.min(100, u.pct * 100)}%` }} />
            <div className="absolute -top-0.5 left-[10%] h-3 w-px bg-foreground/40" />
            <div className="absolute -top-0.5 left-[30%] h-3 w-px bg-foreground/40" />
          </div>
          <p className="text-sm">
            <span className={cn("font-semibold tabular-nums", u.level === "high" && "text-destructive")}>{Math.round(u.pct * 100)}% used</span>{" "}
            of your {formatMoney(card.credit_limit!)} limit ·{" "}
            <span className={cn(u.level === "high" && "font-medium text-destructive")}>
              {u.level === "good" ? "good (10% or less)" : u.level === "ok" ? "okay (10–30%)" : "high (over 30%)"}
            </span>
          </p>
          <div className="grid grid-cols-2 gap-2 text-center">
            {[10, 30].map((pct) => {
              const max = (card.credit_limit! * pct) / 100;
              return (
                <div key={pct} className="rounded-2xl bg-muted px-2 py-2">
                  <p className="text-xs text-muted-foreground">To stay under {pct}%</p>
                  <p className="font-semibold tabular-nums">{formatMoney(Math.max(0, max - card.current_balance))} left</p>
                  <p className="text-[11px] text-muted-foreground">max {formatMoney(max)} at closing</p>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            Utilization is how much of your limit you&apos;re using. Credit scores look at the balance the bank reports, usually the
            one on your statement closing date{st.nextClosing ? ` (next: ${formatShortDate(st.nextClosing)})` : ""}. Under 30% is
            fine; under 10% is best.
            {st.payTo30 > 0 && (
              <> Paying {formatMoney(st.payTo30)} before then brings it to 30%{st.payTo10 > 0 ? `, ${formatMoney(st.payTo10)} brings it to 10%` : ""}.</>
            )}
          </p>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">Add the card&apos;s credit limit in Accounts to see utilization.</p>
      )}
    </div>
  );
}

function Statement({ st }: { st: CardStatus }) {
  const s = st.statement;
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-card shadow-sm p-4">
      <p className="text-sm font-medium">Statement balance</p>
      {s ? (
        <>
          <div className="flex items-baseline justify-between">
            <p className="text-sm text-muted-foreground">Statement closed {formatShortDate(s.date)}</p>
            <p className="text-lg font-semibold tabular-nums">{formatMoney(s.balance)}</p>
          </div>
          {s.left === 0 ? (
            <p className="text-sm">Paid in full ✓ <span className="text-muted-foreground">({formatMoney(s.paid)} paid since it closed)</span></p>
          ) : (
            <p className={cn("text-sm", s.daysToDue !== null && s.daysToDue < 0 && "font-medium text-destructive")}>
              {formatMoney(s.left)} left to pay
              {s.due && (
                <>
                  {" "}by {formatShortDate(s.due)}
                  {s.daysToDue !== null && (s.daysToDue >= 0 ? ` (${s.daysToDue} days)` : " (past due)")}
                </>
              )}
              {s.paid > 0 && <span className="text-muted-foreground"> · {formatMoney(s.paid)} already paid</span>}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Paying the full statement balance by the due date means no interest on those purchases. Paying only the minimum
            leaves the rest to collect interest.
          </p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">No statement yet.</p>
      )}
      {st.missingStatement && (
        <p className="text-xs text-muted-foreground">
          Your statement from {formatShortDate(st.missingStatement)} isn&apos;t in the app yet.{" "}
          <Link href="/import" className="underline underline-offset-2">Import its PDF</Link> to see what&apos;s due.
        </p>
      )}
    </div>
  );
}

function Dates({ card, st }: { card: Card; st: CardStatus }) {
  if (!card.statement_closing_day && !card.payment_due_day) {
    return <p className="text-xs text-muted-foreground">Add the closing and due days in Accounts to see your dates.</p>;
  }
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-card shadow-sm p-4">
      <p className="text-sm font-medium">Closing date vs due date</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm">
        {card.statement_closing_day && (
          <>
            <dt className="text-muted-foreground">Closes</dt>
            <dd>
              the {ordinal(card.statement_closing_day)} of each month
              {st.nextClosing && <span className="text-muted-foreground"> · next {formatShortDate(st.nextClosing)} ({st.daysToClosing} days)</span>}
            </dd>
          </>
        )}
        {card.payment_due_day && (
          <>
            <dt className="text-muted-foreground">Due</dt>
            <dd>the {ordinal(card.payment_due_day)}, after each closing</dd>
          </>
        )}
      </dl>
      <ul className="flex flex-col gap-1.5 text-xs text-muted-foreground">
        <li>
          <span className="font-medium text-foreground">Closing date:</span> the bank adds up everything you owe and makes your
          statement. That total is the statement balance, and it&apos;s usually what gets reported for your credit score.
        </li>
        <li>
          <span className="font-medium text-foreground">Due date:</span> about 3–4 weeks later. Pay the statement balance by
          then to avoid interest. Purchases after the closing date go on the next statement.
        </li>
      </ul>
    </div>
  );
}

function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${s}`;
}
