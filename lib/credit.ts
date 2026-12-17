// Credit goals math: your readiness checklist and a rewards comparison.
// Plain functions with no imports, like lib/budget.ts.
// The app explains and does math about cards YOU chose. It never suggests,
// ranks or recommends a card or any other financial product.

const round2 = (n: number) => Math.round(n * 100) / 100;

export type CardProfile = {
  name: string;
  annual_fee: number;
  base_rate: number; // percent back on everything
  rates: { category_id: string; rate: number }[]; // percent back per category
};

// Yearly rewards on your real spending: average month × 12, minus the fee.
export function yearlyRewards(card: CardProfile, monthlySpendByCategory: Map<string | null, number>) {
  let back = 0;
  const lines: { category_id: string | null; spend: number; rate: number; back: number }[] = [];
  for (const [category_id, perMonth] of monthlySpendByCategory) {
    const rate = card.rates.find((r) => r.category_id === category_id)?.rate ?? card.base_rate;
    const yearly = (perMonth * 12 * rate) / 100;
    back += yearly;
    lines.push({ category_id, spend: round2(perMonth * 12), rate, back: round2(yearly) });
  }
  return { back: round2(back), fee: card.annual_fee, net: round2(back - card.annual_fee), lines: lines.sort((a, b) => b.back - a.back) };
}

export type Check = { label: string; ok: boolean | null; detail: string };

// Your own checklist. `null` = not enough information yet.
export function readiness(input: {
  latestScore: { score: number; scored_on: string } | null;
  targetScore: number | null;
  utilTarget: number; // percent
  currentUtilization: number | null; // 0…1
  lastStatementUtilization: number | null; // 0…1
  lastStatementPaidInFull: boolean | null;
  oldestCardOpened: string | null;
  monthsOpenTarget: number;
  today: string;
}): Check[] {
  const checks: Check[] = [];

  if (input.targetScore) {
    checks.push({
      label: `Score at ${input.targetScore} or more`,
      ok: input.latestScore ? input.latestScore.score >= input.targetScore : null,
      detail: input.latestScore ? `Latest: ${input.latestScore.score} (${input.latestScore.scored_on})` : "Add your score",
    });
  }

  const pct = (x: number) => `${Math.round(x * 100)}%`;
  checks.push({
    label: `Last statement under ${input.utilTarget}% of the limit`,
    ok: input.lastStatementUtilization === null ? null : input.lastStatementUtilization * 100 <= input.utilTarget,
    detail: input.lastStatementUtilization === null ? "Import a statement PDF" : `It was ${pct(input.lastStatementUtilization)}`,
  });
  checks.push({
    label: `Using under ${input.utilTarget}% right now`,
    ok: input.currentUtilization === null ? null : input.currentUtilization * 100 <= input.utilTarget,
    detail: input.currentUtilization === null ? "Add the card's limit in Accounts" : `Now ${pct(input.currentUtilization)}`,
  });
  checks.push({
    label: "Last statement paid in full",
    ok: input.lastStatementPaidInFull,
    detail: input.lastStatementPaidInFull === null ? "Import a statement PDF" : input.lastStatementPaidInFull ? "Paid" : "Not paid in full yet",
  });

  if (input.monthsOpenTarget > 0) {
    const months = input.oldestCardOpened ? monthsBetween(input.oldestCardOpened, input.today) : null;
    checks.push({
      label: `Oldest card open ${input.monthsOpenTarget}+ months`,
      ok: months === null ? null : months >= input.monthsOpenTarget,
      detail: months === null ? "Add when your current card was opened" : `${months} months`,
    });
  }
  return checks;
}

export function monthsBetween(from: string, to: string) {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm) - (td < fd ? 1 : 0);
}

export type Step = { title: string; detail: string; when: string | null; urgent: boolean };

// What to do next, in order, from your own checklist. Habits only: it never
// predicts approval. `when` is a date (YYYY-MM-DD) or null.
export function nextSteps(input: {
  today: string;
  latestScore: { score: number; scored_on: string } | null;
  daysToClosing: number | null;
  nextClosing: string | null;
  payTo: number; // to reach the utilization target before closing
  utilTarget: number;
  statement: { left: number; due: string | null; daysToDue: number | null } | null;
  oldestCardOpened: string | null;
  monthsOpenTarget: number;
}): Step[] {
  const steps: Step[] = [];
  const money = (n: number) => `$${n.toFixed(2)}`;

  if (input.statement && input.statement.left > 0) {
    steps.push({
      title: `Pay the statement: ${money(input.statement.left)}`,
      detail: "Paying it in full by the due date means no interest and an on-time payment, the biggest credit habit.",
      when: input.statement.due,
      urgent: input.statement.daysToDue !== null && input.statement.daysToDue <= 5,
    });
  }

  if (input.nextClosing && input.payTo > 0) {
    steps.push({
      title: `Pay ${money(input.payTo)} before the card closes`,
      detail: `The balance on the closing date is what gets reported. This gets you under ${input.utilTarget}% of the limit.`,
      when: input.nextClosing,
      urgent: input.daysToClosing !== null && input.daysToClosing <= 3,
    });
  }

  const scoreAge = input.latestScore ? Math.round((Date.parse(input.today) - Date.parse(input.latestScore.scored_on)) / 86_400_000) : null;
  if (scoreAge === null || scoreAge > 30) {
    steps.push({
      title: "Check your score",
      detail: scoreAge === null ? "Add your first score on this page." : `Your last score is ${scoreAge} days old. Once a month is enough.`,
      when: null,
      urgent: false,
    });
  }

  if (input.oldestCardOpened && input.monthsOpenTarget > 0) {
    const [y, m, d] = input.oldestCardOpened.split("-").map(Number);
    const ready = new Date(Date.UTC(y, m - 1 + input.monthsOpenTarget, d)).toISOString().slice(0, 10);
    if (ready > input.today) {
      steps.push({ title: `Keep your card open until ${input.monthsOpenTarget} months`, detail: "Account age counts. Don't close your oldest card.", when: ready, urgent: false });
    }
  }

  return steps.sort((a, b) => (a.when ?? "9999").localeCompare(b.when ?? "9999"));
}
