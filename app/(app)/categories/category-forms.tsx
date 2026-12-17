"use client";

import { useActionState } from "react";
import { addCategory, saveBudgets } from "./actions";
import type { Category } from "@/lib/types";
import { formatMoney } from "@/lib/format";
import { FormMessage, fieldClass, type ActionState } from "@/components/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function BudgetForm({ categories, monthlyIncome, average }: { categories: Category[]; monthlyIncome: number; average: Record<string, number> }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveBudgets, null);
  const total = categories.reduce((sum, c) => sum + c.monthly_budget, 0);

  return (
    <form action={action} className="flex flex-col gap-4">
      <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
        {categories.map((c) => (
          <li key={c.id} className="flex items-center gap-3 p-3">
            <span className="size-3 shrink-0 rounded-full border" style={{ backgroundColor: c.neutral_color }} aria-hidden />
            <label htmlFor={`budget_${c.id}`} className="flex-1 text-sm">
              {c.name}
              {average[c.id] > 0 && (
                <span className={`block text-xs ${average[c.id] > c.monthly_budget ? "text-destructive" : "text-muted-foreground"}`}>
                  you spend about {formatMoney(average[c.id])}
                </span>
              )}
            </label>
            <div className="relative w-28">
              <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground">$</span>
              <Input
                id={`budget_${c.id}`}
                name={`budget_${c.id}`}
                type="number"
                min="0"
                step="1"
                inputMode="decimal"
                defaultValue={c.monthly_budget}
                className={`${fieldClass} pl-6 text-right tabular-nums`}
              />
            </div>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        Total budgets {formatMoney(total)} / month · estimated take-home {formatMoney(monthlyIncome)} / month
      </p>
      {total > monthlyIncome && (
        <p className="rounded-2xl bg-destructive/10 px-3 py-2 text-sm text-destructive">Your budgets add up to {formatMoney(total - monthlyIncome)} more than you bring home.</p>
      )}
      <Button type="submit" disabled={pending} className="h-11 text-base">
        {pending ? "Saving…" : "Save budgets"}
      </Button>
      <FormMessage state={state} />
    </form>
  );
}

export function AddCategoryForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(addCategory, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <h2 className="font-medium">Add a category</h2>
      <div className="flex gap-2">
        <Input name="name" placeholder="Name" required aria-label="Category name" className={fieldClass} />
        <Input name="monthly_budget" type="number" min="0" inputMode="decimal" placeholder="$ budget" aria-label="Monthly budget" className={`${fieldClass} w-28`} />
      </div>
      <Button type="submit" variant="outline" disabled={pending} className="h-11 text-base">Add</Button>
      <FormMessage state={state} />
    </form>
  );
}
