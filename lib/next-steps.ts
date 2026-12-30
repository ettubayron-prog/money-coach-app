// What to do when money is tight. Plain math, no AI.
import { addDays, formatShortDate } from "./dates";
import { daysBetween } from "./card";
import { formatMoney } from "./format";

// `varies`: what arrived is what was left after advances, so it says when payday is, not how much.
type Pay = { pay_date: string; net_amount: number; varies?: boolean };

// DailyPay's payday deposit names the employer. Everything else it sends is an advance.
const DAILYPAY = /DAILY ?PAY/i;
const isAdvance = (description: string) => DAILYPAY.test(description) && !/TARGET/i.test(description);

// Logged paychecks plus synced payroll deposits, newest first. A deposit linked to a
// logged paycheck counts once, and an advance is not a payday.
export function payHistory(
  logged: (Pay & { transaction_id: string | null })[],
  deposits: { id: string; date: string; amount: number; original_description: string }[]
): Pay[] {
  const linked = new Set(logged.map((p) => p.transaction_id));
  const fromDailyPay = new Set(deposits.filter((d) => DAILYPAY.test(d.original_description)).map((d) => d.id));
  const all: Pay[] = [
    ...logged.map((p) => ({ ...p, varies: fromDailyPay.has(p.transaction_id ?? "") })),
    ...deposits
      .filter((d) => !linked.has(d.id) && !isAdvance(d.original_description))
      .map((d) => ({ pay_date: d.date, net_amount: d.amount, varies: fromDailyPay.has(d.id) })),
  ];
  // A paycheck split between two accounts is one payday.
  const byDate = new Map<string, Pay>();
  for (const p of all) {
    const day = byDate.get(p.pay_date);
    byDate.set(p.pay_date, { pay_date: p.pay_date, net_amount: (day?.net_amount ?? 0) + p.net_amount, varies: day?.varies || p.varies });
  }
  return [...byDate.values()].sort((a, b) => b.pay_date.localeCompare(a.pay_date));
}

// Median of the last 4 paychecks, on the usual weekday and rhythm. Newest first.
export function nextPaycheck(paychecks: Pay[], today: string) {
  const last = paychecks.slice(0, 4);
  // Fewer than 3 paydays, or nothing in two months: don't guess.
  if (last.length < 3 || daysBetween(last[0].pay_date, today) > 60) return null;
  const median = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  };
  const weekdays = last.map((p) => new Date(p.pay_date).getUTCDay());
  const count = (day: number) => weekdays.filter((d) => d === day).length;
  const usual = [...weekdays].sort((a, b) => count(b) - count(a))[0];
  const gaps = last.slice(1).map((p, i) => daysBetween(p.pay_date, last[i].pay_date));
  const step = Math.max(1, Math.round(median(gaps) / 7)) * 7;
  // No clear rhythm, no payday.
  if (gaps.some((g) => Math.abs(g - step) > 3)) return null;
  // Move the last payday to the usual weekday first (one late deposit shouldn't shift the rest).
  let date = addDays(last[0].pay_date, ((usual - weekdays[0] + 10) % 7) - 3);
  while (date <= today || date <= last[0].pay_date) date = addDays(date, step);
  const amount = last.some((p) => p.varies) ? null : Math.round(median(last.map((p) => p.net_amount)) * 100) / 100;
  return { date, amount };
}

// How many days the safe number has to last, counting today: to the end of the month,
// or to the day before payday when that comes later (no new money arrives before it).
export function daysToCover(today: string, daysLeftInMonth: number, payday: string | null): number {
  return Math.max(daysLeftInMonth, payday ? daysBetween(today, payday) : 0);
}

export function homeSteps(input: {
  today: string;
  safe: number;
  atRisk: boolean; // a category is over or heading there
  paychecks: Pay[];
  cards: { name: string; current_balance: number; credit_limit: number | null; nextClosing: string | null }[];
}): string[] {
  if (input.safe >= 0 && !input.atRisk) return [];
  const steps: string[] = [];

  const pay = input.safe < 0 ? nextPaycheck(input.paychecks, input.today) : null;
  // No amount, no promise that it covers anything.
  if (pay && pay.amount !== null) {
    const gap = -input.safe;
    const when = `about ${formatMoney(pay.amount)} on ${formatShortDate(pay.date)}`;
    steps.push(
      pay.amount >= gap
        ? `Your next paycheck (${when}) covers the ${formatMoney(gap)} gap.`
        : `Your next paycheck (${when}) leaves you ${formatMoney(gap - pay.amount)} short. Hold off on extra spending.`
    );
  }

  for (const c of input.cards) {
    const limit = c.credit_limit ?? 0;
    if (!limit || !c.nextClosing || daysBetween(input.today, c.nextClosing) > 7 || c.current_balance / limit <= 0.3) continue;
    // 29% leaves room under the 30% line.
    const amount = Math.ceil(Math.round((c.current_balance - 0.29 * limit) * 100) / 100);
    steps.push(`Pay ${formatMoney(amount)} on your ${c.name} before ${formatShortDate(c.nextClosing)} so it closes under 30% used.`);
  }
  return steps.slice(0, 2);
}
