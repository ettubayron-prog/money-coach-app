// What's coming up: scheduled payments plus each credit card's closing and
// due dates. Plain functions with no imports, like lib/budget.ts.

export type Frequency = "monthly" | "yearly" | "once";

export type ScheduledPayment = {
  id: string;
  name: string;
  amount: number;
  frequency: string;
  next_due_date: string;
  account_id: string | null;
};

export type CardDates = {
  id: string;
  name: string;
  statement_closing_day: number | null;
  payment_due_day: number | null;
};

export type CalendarEvent = {
  date: string;
  kind: "payment" | "closing" | "due" | "subscription";
  title: string;
  amount: number | null;
  sourceId: string; // scheduled payment id or card id
};

function iso(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
}
function daysIn(y: number, m: number) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
function onDay(y: number, m: number, day: number) {
  return iso(y, m, Math.min(day, daysIn(y, m)));
}

// "2026-01-31" + 1 month → "2026-02-28" (stays at the end of short months).
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  return onDay(target.getUTCFullYear(), target.getUTCMonth() + 1, d);
}

// The due date after this one, or null for one-time payments.
export function nextOccurrence(date: string, frequency: string): string | null {
  if (frequency === "monthly") return addMonths(date, 1);
  if (frequency === "yearly") return addMonths(date, 12);
  return null;
}

// Every event from `start` to `end` (both included).
export function eventsBetween(start: string, end: string, payments: ScheduledPayment[], cards: CardDates[]): CalendarEvent[] {
  const events: CalendarEvent[] = [];

  for (const p of payments) {
    // Past due dates still show (it hasn't been marked paid yet).
    // Counted from the first date each time, so the 31st comes back after February.
    const step = p.frequency === "monthly" ? 1 : p.frequency === "yearly" ? 12 : 0;
    for (let n = 0; n < (step ? 400 : 1); n++) {
      const date = addMonths(p.next_due_date, n * step);
      if (date > end) break;
      if (date >= start) events.push({ date, kind: "payment", title: p.name, amount: p.amount, sourceId: p.id });
    }
  }

  // Card dates repeat every month; walk month by month through the range.
  const [sy, sm] = start.split("-").map(Number);
  for (let i = 0; ; i++) {
    const first = new Date(Date.UTC(sy, sm - 1 + i, 1));
    const y = first.getUTCFullYear();
    const m = first.getUTCMonth() + 1;
    if (iso(y, m, 1) > end) break;
    for (const c of cards) {
      if (c.statement_closing_day) {
        const date = onDay(y, m, c.statement_closing_day);
        if (date >= start && date <= end) events.push({ date, kind: "closing", title: `${c.name} statement closes`, amount: null, sourceId: c.id });
      }
      if (c.payment_due_day) {
        const date = onDay(y, m, c.payment_due_day);
        if (date >= start && date <= end) events.push({ date, kind: "due", title: `${c.name} payment due`, amount: null, sourceId: c.id });
      }
    }
  }

  return events.sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind));
}
