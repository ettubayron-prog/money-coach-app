"use client";

import { useActionState, useState, useTransition } from "react";
import { addGoal, addToGoal, whereToFindIt, type DifferenceResult } from "./actions";
import { Field, FormMessage, fieldClass, type ActionState } from "@/components/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";

export function AddMoneyForm({ goalId, perPaycheck }: { goalId: string; perPaycheck: number }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addToGoal, null);
  return (
    <form action={action} className="flex flex-col gap-1">
      <input type="hidden" name="id" value={goalId} />
      <div className="flex gap-2">
        <div className="relative flex-1">
          <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground">$</span>
          <Input
            name="amount"
            type="number"
            step="0.01"
            inputMode="decimal"
            placeholder={perPaycheck > 0 ? perPaycheck.toFixed(2) : "0.00"}
            aria-label="Amount to add (negative to take out)"
            className={`${fieldClass} pl-6 tabular-nums`}
          />
        </div>
        <Button type="submit" variant="outline" disabled={pending} className="h-11 text-base">
          {pending ? "Saving…" : "Add money"}
        </Button>
      </div>
      {state && !state.ok && <FormMessage state={state} />}
    </form>
  );
}

export function NewGoalForm({ minDate }: { minDate: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addGoal, null);
  const [name, setName] = useState("");
  return (
    <form action={action} className="flex flex-col gap-3">
      <h2 className="font-medium">New goal</h2>
      <div className="flex flex-wrap gap-2">
        {["Emergency fund", "Laptop", "School costs", "Trip"].map((n) => (
          <Button key={n} type="button" variant="outline" size="sm" onClick={() => setName(n)}>{n}</Button>
        ))}
      </div>
      <Field label="What for?" htmlFor="goal_name">
        <Input id="goal_name" name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Spring break trip" required className={fieldClass} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Target" htmlFor="goal_target">
          <Input id="goal_target" name="target_amount" type="number" min="1" step="0.01" inputMode="decimal" required className={fieldClass} />
        </Field>
        <Field label="Saved so far" htmlFor="goal_current">
          <Input id="goal_current" name="current_amount" type="number" min="0" step="0.01" inputMode="decimal" placeholder="0" className={fieldClass} />
        </Field>
      </div>
      <Field label="By when?" htmlFor="goal_date">
        <Input id="goal_date" name="target_date" type="date" min={minDate} required className={fieldClass} />
      </Field>
      <Button type="submit" disabled={pending} className="h-11 text-base">
        {pending ? "Adding…" : "Add goal"}
      </Button>
      <FormMessage state={state} />
    </form>
  );
}

// "Where do I find the difference?": Claude looks at your last 3 months.
export function FindTheDifference() {
  const [result, setResult] = useState<DifferenceResult | null>(null);
  const [busy, startTransition] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <Button variant="outline" disabled={busy} onClick={() => startTransition(async () => setResult(await whereToFindIt()))} className="h-11 text-base">
        {busy ? "Looking at your last 3 months…" : "Where do I find the difference?"}
      </Button>
      {result && !result.ok && <p className="text-sm text-destructive">{result.message}</p>}
      {result?.ok && (
        <div className="flex flex-col gap-3 rounded-xl bg-muted p-4" role="status">
          <p className="text-sm">{result.data.summary}</p>
          <ol className="flex flex-col gap-3">
            {result.data.suggestions.map((s) => (
              <li key={s.title} className="flex flex-col gap-0.5">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm font-medium">{s.title}</p>
                  <p className="shrink-0 text-sm font-medium tabular-nums">+{formatMoney(s.monthly_saving)}/mo</p>
                </div>
                <p className="text-xs text-muted-foreground">{s.detail}</p>
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted-foreground">
            Ideas from your own spending, not financial advice. Total if you did all of them:{" "}
            {formatMoney(result.data.suggestions.reduce((sum, s) => sum + s.monthly_saving, 0))}/month.
          </p>
        </div>
      )}
    </div>
  );
}
