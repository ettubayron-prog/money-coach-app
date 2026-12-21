import { cn } from "@/lib/utils";

// Total spending per month for the last 6 months. Amber = over the total budget.
export function SixMonthTrend({ months, budgetTotal }: { months: { label: string; spent: number }[]; budgetTotal: number }) {
  const max = Math.max(budgetTotal, ...months.map((m) => m.spent), 1);
  const dollars = (v: number) => `$${Math.round(v).toLocaleString("en-US")}`;
  return (
    <figure className="rounded-2xl bg-card p-4 shadow-sm">
      <ul className="flex h-40 items-end gap-2">
        {months.map((m) => (
          <li key={m.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[11px] tabular-nums text-muted-foreground">{dollars(m.spent)}</span>
            <div
              className={cn("w-full rounded-t-lg", budgetTotal > 0 && m.spent > budgetTotal ? "bg-warning-bar" : "bg-foreground")}
              style={{ height: `${(m.spent / max) * 75}%` }}
              aria-hidden
            />
            <span className="text-xs">{m.label}</span>
          </li>
        ))}
      </ul>
      {budgetTotal > 0 && <figcaption className="mt-2 text-xs text-muted-foreground">Monthly budget: {dollars(budgetTotal)}</figcaption>}
    </figure>
  );
}
