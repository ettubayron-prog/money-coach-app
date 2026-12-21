// What to do when money is tight. Plain math, no AI.
import { addDays, formatShortDate } from "./dates";
import { daysBetween } from "./card";
import { formatMoney } from "./format";

// Median of the last 4 paychecks, on the usual weekday and rhythm. Newest first.
export function nextPaycheck(paychecks: { pay_date: string; net_amount: number }[], today: string) {
  const last = paychecks.slice(0, 4);
  // Nothing in two months: don't guess.
  if (!last.length || daysBetween(last[0].pay_date, today) > 60) return null;
  const median = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  };
  const weekdays = last.map((p) => new Date(p.pay_date).getUTCDay());
  const count = (day: number) => weekdays.filter((d) => d === day).length;
  const usual = [...weekdays].sort((a, b) => count(b) - count(a))[0];
  const gaps = last.slice(1).map((p, i) => daysBetween(p.pay_date, last[i].pay_date));
  const step = gaps.length ? Math.max(1, Math.round(median(gaps) / 7)) * 7 : 7;
  // Move the last payday to the usual weekday first (one late deposit shouldn't shift the rest).
  let date = addDays(last[0].pay_date, ((usual - weekdays[0] + 10) % 7) - 3);
  while (date <= today || date <= last[0].pay_date) date = addDays(date, step);
  return { date, amount: Math.round(median(last.map((p) => p.net_amount)) * 100) / 100 };
}

export function homeSteps(input: {
  today: string;
  safe: number;
  atRisk: boolean; // a category is over or heading there
  paychecks: { pay_date: string; net_amount: number }[];
  cards: { name: string; current_balance: number; credit_limit: number | null; nextClosing: string | null }[];
}): string[] {
  if (input.safe >= 0 && !input.atRisk) return [];
  const steps: string[] = [];

  const pay = input.safe < 0 ? nextPaycheck(input.paychecks, input.today) : null;
  if (pay) {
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
    steps.push(`Pay ${formatMoney(amount)} on your ${c.name} before ${formatShortDate(c.nextClosing)} to report under 30%.`);
  }
  return steps.slice(0, 2);
}
