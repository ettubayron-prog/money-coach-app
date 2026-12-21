"use client";

import { useActionState } from "react";
import { saveBudgets } from "./actions";
import { formatMoney } from "@/lib/format";
import { FormMessage, type ActionState } from "@/components/form";
import { Button } from "@/components/ui/button";

export type Suggestion = { id: string; name: string; current: number; suggested: number };

// Accepting posts the same "budget_<id>" fields as the main budget form.
export function Suggestions({ rows }: { rows: Suggestion[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveBudgets, null);
  if (!rows.length) return <FormMessage state={state} />;

  return (
    <section className="flex flex-col gap-3" aria-busy={pending}>
      <div>
        <h2 className="font-medium">Suggest budgets</h2>
        <p className="text-sm text-muted-foreground">From your last 3 full months.</p>
      </div>
      <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center gap-3 p-3 text-sm">
            <span className="flex-1">
              {r.name}
              <span className="block text-xs text-muted-foreground tabular-nums">
                {formatMoney(r.current)} now → {formatMoney(r.suggested)}
              </span>
            </span>
            <form action={action}>
              <input type="hidden" name={`budget_${r.id}`} value={r.suggested} />
              <Button type="submit" variant="outline" className="h-11" disabled={pending} aria-label={`Accept ${formatMoney(r.suggested)} for ${r.name}`}>
                Accept
              </Button>
            </form>
          </li>
        ))}
      </ul>
      {rows.length > 1 && (
        <form action={action}>
          {rows.map((r) => (
            <input key={r.id} type="hidden" name={`budget_${r.id}`} value={r.suggested} />
          ))}
          <Button type="submit" variant="outline" className="h-11 w-full" disabled={pending}>Accept all</Button>
        </form>
      )}
      <FormMessage state={state} />
    </section>
  );
}
