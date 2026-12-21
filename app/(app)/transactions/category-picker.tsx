"use client";

import { useState, useTransition } from "react";
import { Select } from "@/components/select";
import { chooseCategory } from "../review/actions";

// Change a purchase's category in place. Choosing one also saves a rule for that merchant.
export function CategoryPicker({ transactionId, value, categories, label }: {
  transactionId: string;
  value: string | null;
  categories: { id: string; name: string }[];
  label: string;
}) {
  const [busy, startTransition] = useTransition();
  const [picked, setPicked] = useState<string>();
  return (
    <Select
      aria-label={`Category for ${label}`}
      disabled={busy}
      value={picked ?? value ?? ""}
      onChange={(id) => {
        if (!id) return;
        setPicked(id);
        startTransition(async () => void (await chooseCategory(transactionId, id)));
      }}
    >
      {!value && <option value="">Needs a category</option>}
      {categories.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </Select>
  );
}
