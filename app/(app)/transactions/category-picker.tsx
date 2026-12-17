"use client";

import { useTransition } from "react";
import { ChevronDown } from "lucide-react";
import { chooseCategory } from "../review/actions";

// Change a purchase's category in place. It looks like text (the category
// name), with the phone's own picker invisibly on top of it, so it's only as
// wide as the name. Choosing one also saves a rule for that merchant.
export function CategoryPicker({ transactionId, value, categories, label }: {
  transactionId: string;
  value: string | null;
  categories: { id: string; name: string }[];
  label: string;
}) {
  const [busy, startTransition] = useTransition();
  const current = categories.find((c) => c.id === value)?.name ?? "Needs a category";
  return (
    <span className="relative inline-flex max-w-full items-center gap-0.5 underline decoration-dotted underline-offset-2 has-focus-visible:ring-2 has-focus-visible:ring-ring/50">
      <span className={busy ? "truncate opacity-50" : "truncate"}>{current}</span>
      <ChevronDown className="size-3 shrink-0" aria-hidden />
      <select
        aria-label={`Category for ${label}`}
        disabled={busy}
        value={value ?? ""}
        onChange={(e) => {
          const id = e.target.value;
          if (id) startTransition(async () => void (await chooseCategory(transactionId, id)));
        }}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {!value && <option value="">Needs a category</option>}
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </span>
  );
}
