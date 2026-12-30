// Savings goal math: how much per month and per paycheck, and whether
// you're on pace. Plain functions with no imports, like lib/budget.ts.

const round2 = (n: number) => Math.round(n * 100) / 100;
const ceilCents = (n: number) => Math.ceil(Math.round(n * 1_000_000) / 10_000) / 100;
const DAY = 86_400_000;
const AVG_MONTH_DAYS = 30.44;

export type GoalPlan = {
  remaining: number;
  daysLeft: number;
  perMonth: number;
  perPaycheck: number; // you're paid every 2 weeks
  paychecksLeft: number;
  status: "done" | "on track" | "behind" | "past due";
  behindBy: number; // how far below a straight line from start to target
};

export function goalPlan(
  goal: { target_amount: number; current_amount: number; target_date: string; created_at: string },
  today: string
): GoalPlan {
  const remaining = round2(Math.max(0, goal.target_amount - goal.current_amount));
  const daysLeft = Math.max(0, Math.round((Date.parse(goal.target_date) - Date.parse(today)) / DAY));
  const monthsLeft = daysLeft / AVG_MONTH_DAYS;
  const paychecksLeft = Math.max(1, Math.floor(daysLeft / 14));

  // Where you'd be if you saved the same amount every day since creating the goal.
  const start = goal.created_at.slice(0, 10);
  const total = Math.max(1, (Date.parse(goal.target_date) - Date.parse(start)) / DAY);
  const elapsed = Math.min(total, Math.max(0, (Date.parse(today) - Date.parse(start)) / DAY));
  const expected = goal.target_amount * (elapsed / total);
  const behindBy = round2(Math.max(0, expected - goal.current_amount));

  let status: GoalPlan["status"];
  if (remaining === 0) status = "done";
  else if (daysLeft === 0) status = "past due";
  else status = behindBy > goal.target_amount * 0.02 ? "behind" : "on track";

  return {
    remaining,
    daysLeft,
    // Rounded up to the cent, so saving this amount every time really gets there.
    perMonth: monthsLeft >= 1 ? ceilCents(remaining / monthsLeft) : remaining,
    perPaycheck: ceilCents(remaining / paychecksLeft),
    paychecksLeft,
    status,
    behindBy,
  };
}
