// Credit card math: statement dates, what's due, and utilization.
// Plain functions with no imports, like lib/budget.ts.

const round2 = (n: number) => Math.round(n * 100) / 100;

function parts(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return { y, m, d };
}
function iso(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
}
function daysIn(y: number, m: number) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
// Day 31 in a 30-day month means the 30th (that's what banks do).
function dayInMonth(y: number, m: number, day: number) {
  return iso(y, m, Math.min(day, daysIn(y, m)));
}

// First date on or after `from` that falls on `day` of its month.
export function onOrAfter(from: string, day: number): string {
  const { y, m } = parts(from);
  const here = dayInMonth(y, m, day);
  return here >= from ? here : dayInMonth(y, m + 1, day);
}
// First date strictly after `from` that falls on `day`.
export function after(from: string, day: number): string {
  const { y, m } = parts(from);
  const here = dayInMonth(y, m, day);
  return here > from ? here : dayInMonth(y, m + 1, day);
}
// Last date strictly before `from` that falls on `day`.
export function before(from: string, day: number): string {
  const { y, m } = parts(from);
  const here = dayInMonth(y, m, day);
  return here < from ? here : dayInMonth(y, m - 1, day);
}

export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

export type Utilization = { pct: number; level: "good" | "ok" | "high" };

// Under 10% is good, 10–30% is okay, above 30% is high.
export function utilization(balance: number, limit: number | null): Utilization | null {
  if (!limit || limit <= 0) return null;
  const pct = Math.max(0, balance) / limit;
  return { pct, level: pct <= 0.1 ? "good" : pct <= 0.3 ? "ok" : "high" };
}

export type CardStatus = {
  nextClosing: string | null;
  daysToClosing: number | null;
  utilization: Utilization | null;
  // How much to pay before the closing date to get under 30% / 10%.
  payTo30: number;
  payTo10: number;
  statement: {
    date: string; // closing date of the statement we know
    balance: number;
    due: string | null;
    daysToDue: number | null;
    paid: number; // payments to the card since that statement
    left: number;
  } | null;
  // A newer statement has closed but isn't in the app yet (import its PDF).
  missingStatement: string | null;
};

export function cardStatus(
  card: {
    current_balance: number;
    credit_limit: number | null;
    statement_closing_day: number | null;
    payment_due_day: number | null;
    last_statement_balance: number | null;
    last_statement_date: string | null;
  },
  paymentsAfter: (date: string) => number,
  today: string
): CardStatus {
  const util = utilization(card.current_balance, card.credit_limit);
  const nextClosing = card.statement_closing_day ? onOrAfter(today, card.statement_closing_day) : null;
  const latestClosed = card.statement_closing_day ? before(today, card.statement_closing_day) : null;

  let statement: CardStatus["statement"] = null;
  if (card.last_statement_balance !== null && card.last_statement_date) {
    const due = card.payment_due_day ? after(card.last_statement_date, card.payment_due_day) : null;
    const paid = round2(paymentsAfter(card.last_statement_date));
    statement = {
      date: card.last_statement_date,
      balance: card.last_statement_balance,
      due,
      daysToDue: due ? daysBetween(today, due) : null,
      paid,
      left: round2(Math.max(0, card.last_statement_balance - paid)),
    };
  }

  const limit = card.credit_limit ?? 0;
  return {
    nextClosing,
    daysToClosing: nextClosing ? daysBetween(today, nextClosing) : null,
    utilization: util,
    payTo30: round2(Math.max(0, card.current_balance - 0.3 * limit)),
    payTo10: round2(Math.max(0, card.current_balance - 0.1 * limit)),
    statement,
    missingStatement: latestClosed && (!statement || statement.date < latestClosed) ? latestClosed : null,
  };
}

// Months and interest to clear a balance paying the same amount each month.
// null = the payment doesn't cover the interest, so it never ends.
export function payoff(balance: number, apr: number, payment: number): { months: number; interest: number } | "over 50 years" | null {
  if (balance <= 0) return { months: 0, interest: 0 };
  let left = balance;
  let interest = 0;
  for (let months = 1; months <= 600; months++) {
    const charge = round2((left * apr) / 100 / 12);
    if (payment <= charge) return null;
    interest = round2(interest + charge);
    left = round2(left + charge - payment);
    if (left <= 0) return { months, interest };
  }
  return "over 50 years";
}
