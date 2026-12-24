import { ConfirmButton } from "@/components/confirm-button";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import { addDays, formatShortDate, todayNY } from "@/lib/dates";
import { goalPlan, type GoalPlan } from "@/lib/goals";
import { recentHistory } from "@/lib/history";
import { cn } from "@/lib/utils";
import { PageHeader, Loading } from "@/components/page-header";
import { deleteGoal } from "./actions";
import { AddMoneyForm, FindTheDifference, NewGoalForm } from "./goal-forms";

export default function GoalsPage() {
  return (
    <>
      <PageHeader title="Savings goals" back="/more" />
      <Suspense fallback={<Loading />}>
        <Goals />
      </Suspense>
    </>
  );
}

async function Goals() {
  const supabase = await createClient();
  const today = todayNY();
  const [goals, history] = await Promise.all([
    supabase.from("savings_goals").select("*").order("target_date"),
    recentHistory(supabase, today),
  ]);
  if (goals.error) throw goals.error;

  const items = goals.data.map((g) => ({ g, plan: goalPlan(g, today) }));
  const open = items.filter((x) => x.plan.status !== "done" && x.plan.status !== "past due");
  const neededPerMonth = open.reduce((s, x) => s + x.plan.perMonth, 0);
  const neededPerPaycheck = open.reduce((s, x) => s + x.plan.perPaycheck, 0);
  const gap = history.avgLeft === null ? null : neededPerMonth - history.avgLeft;

  return (
    <div className="flex flex-col gap-8">
      {open.length > 0 && (
        // Pace check for all goals together vs what you usually have left.
        <section className="flex flex-col gap-3 rounded-2xl bg-card shadow-sm p-4">
          <p className="text-sm">
            Your goals need <span className="font-semibold tabular-nums">{formatMoney(neededPerMonth)}</span> a month, about{" "}
            <span className="font-semibold tabular-nums">{formatMoney(neededPerPaycheck)}</span> from each paycheck.
          </p>
          {history.avgLeft === null ? (
            <p className="text-sm text-muted-foreground">After a full month of data, you&apos;ll see if that fits.</p>
          ) : (
            <p className="text-sm text-muted-foreground">
              In the last {history.months.length === 1 ? "month" : `${history.months.length} months`} you had{" "}
              <span className={cn("font-medium tabular-nums", history.avgLeft < 0 ? "text-warning" : "text-foreground")}>
                {formatMoney(history.avgLeft)}
              </span>{" "}
              left a month after spending.{" "}
              {gap !== null && gap > 0 ? (
                <span className="font-medium text-warning">That&apos;s {formatMoney(gap)} a month short.</span>
              ) : (
                <span className="font-medium text-foreground">covered</span>
              )}
            </p>
          )}
          {gap !== null && gap > 0 && <FindTheDifference />}
        </section>
      )}

      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No goals yet. Add one below.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map(({ g, plan }) => (
            <li key={g.id} className="flex flex-col gap-3 rounded-2xl bg-card shadow-sm p-4">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{g.name}</p>
                  <p className="text-xs text-muted-foreground">by {formatShortDate(g.target_date)}, {g.target_date.slice(0, 4)}</p>
                </div>
                <p className="text-2xl font-semibold tabular-nums">{Math.round(Math.min(100, (g.current_amount / g.target_amount) * 100))}%</p>
                <StatusBadge plan={plan} />
                <form action={deleteGoal}>
                  <input type="hidden" name="id" value={g.id} />
                  <ConfirmButton message={`Delete the goal ${g.name}?`} variant="ghost" size="sm" aria-label={`Delete ${g.name}`}>✕</ConfirmButton>
                </form>
              </div>
              <div className="h-2 rounded-full bg-muted" aria-hidden>
                <div className="h-2 rounded-full bg-foreground/70" style={{ width: `${Math.min(100, (g.current_amount / g.target_amount) * 100)}%` }} />
              </div>
              <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
                <span>{formatMoney(g.current_amount)} / {formatMoney(g.target_amount)}</span>
                {plan.status !== "done" && <span>{formatMoney(plan.remaining)} to go</span>}
              </div>
              {plan.status !== "done" && plan.status !== "past due" && (
                <p className="text-sm tabular-nums">
                  {formatMoney(plan.perMonth)}/month · {formatMoney(plan.perPaycheck)}/paycheck
                </p>
              )}
              {plan.status === "done" && <p className="text-lg font-semibold text-positive">You saved all of it.</p>}
              {plan.status === "behind" && (
                <p className="text-xs text-warning">
                  {formatMoney(plan.behindBy)} behind where a steady pace would be today.
                </p>
              )}
              {plan.status !== "done" && <AddMoneyForm goalId={g.id} perPaycheck={plan.perPaycheck} />}
            </li>
          ))}
        </ul>
      )}

      <NewGoalForm minDate={addDays(today, 1)} />
    </div>
  );
}

function StatusBadge({ plan }: { plan: GoalPlan }) {
  const label = { done: "Done", "on track": "On track", behind: "Behind", "past due": "Date passed" }[plan.status];
  return (
    <span
      className={cn(
        "shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium",
        plan.status === "behind" || plan.status === "past due" ? "bg-warning-bg text-warning" : "bg-muted text-muted-foreground"
      )}
    >
      {label}
    </span>
  );
}
