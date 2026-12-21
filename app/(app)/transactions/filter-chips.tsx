"use client";

import { useRouter } from "next/navigation";
import { Select } from "@/components/select";
import { cn } from "@/lib/utils";

type Option = { value: string; label: string };

// Month, account and category: picking one applies it right away.
export function FilterChips({ current, months, accounts, categories }: {
  current: { q: string; month: string; account: string; category: string };
  months: Option[];
  accounts: Option[];
  categories: Option[];
}) {
  const router = useRouter();
  const chips = [
    { key: "month", label: "Month", options: [{ value: "", label: "All months" }, ...months] },
    { key: "account", label: "Account", options: [{ value: "", label: "All accounts" }, ...accounts] },
    { key: "category", label: "Category", options: [{ value: "", label: "All categories" }, ...categories] },
  ] as const;
  const apply = (key: string, value: string) => {
    const params = new URLSearchParams(Object.entries({ ...current, [key]: value }).filter(([, v]) => v));
    router.push(`/transactions?${params}`);
  };

  return (
    <div className="flex flex-wrap gap-2">
      {chips.map((chip) => (
        <Select
          key={chip.key}
          aria-label={chip.label}
          value={current[chip.key]}
          onChange={(v) => apply(chip.key, v)}
          className={cn("w-auto max-w-full rounded-full px-4 text-sm font-medium", current[chip.key] && "border-foreground bg-foreground text-background")}
        >
          {chip.options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </Select>
      ))}
    </div>
  );
}
