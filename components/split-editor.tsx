"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fieldClass, FormMessage} from "@/components/form";
import { Select } from "@/components/select";
import { formatMoney } from "@/lib/format";
import { splitRemainder } from "@/lib/splits";
import { saveSplits } from "@/app/(app)/transactions/actions";

type Part = { category_id: string; amount: string };

// Divide one purchase between categories. Collapsed until asked for.
export function SplitEditor({ transactionId, total, categories, splits, merchant, keepOpen }: {
  transactionId: string;
  total: number;
  categories: { id: string; name: string }[];
  splits: { category_id: string | null; amount: number }[];
  merchant: string;
  keepOpen?: boolean; // stay open after saving, so the result stays on screen
}) {
  const blank = { category_id: "", amount: "" };
  const saved = splits.map((s) => ({ category_id: s.category_id ?? "", amount: String(s.amount) }));
  const [open, setOpen] = useState(false);
  const [parts, setParts] = useState<Part[]>(saved.length ? saved : [blank, blank]);
  const [message, setMessage] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, startTransition] = useTransition();

  const numbers = parts.map((p) => ({ category_id: p.category_id, amount: Number(p.amount) }));
  const left = splitRemainder(total, numbers);
  const ready = left === 0 && numbers.every((p) => p.category_id && p.amount > 0);
  const set = (i: number, change: Partial<Part>) => setParts(parts.map((p, j) => (i === j ? { ...p, ...change } : p)));
  const save = (value: typeof numbers) =>
    startTransition(async () => {
      const result = await saveSplits(transactionId, value);
      setMessage(result);
      if (result.ok && !keepOpen) setOpen(false);
    });

  if (!open)
    return (
      <Button variant="ghost" className="h-11 self-start px-2" onClick={() => setOpen(true)} aria-label={`Split ${merchant}`}>
        {saved.length ? "Edit split" : "Split"}
      </Button>
    );

  return (
    <div className="flex flex-col gap-2" aria-busy={busy}>
      {parts.map((p, i) => (
        <div key={i} className="grid grid-cols-[1fr_7rem] gap-2">
          <Select aria-label={`Category of part ${i + 1}`} value={p.category_id} onChange={(v) => set(i, { category_id: v })}>
            <option value="">Category…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
          <Input type="number" inputMode="decimal" min="0.01" step="0.01" aria-label={`Amount of part ${i + 1}`} placeholder="0.00" value={p.amount} onChange={(e) => set(i, { amount: e.target.value })} className={fieldClass} />
        </div>
      ))}
      <p className={ready ? "flex justify-between gap-2 rounded-xl bg-positive/10 px-3 py-2 text-sm text-positive" : "text-xs text-muted-foreground"} role="status">
        {ready ? (
          <>
            <span>✓ Adds up to the charge</span>
            <span className="amount">{formatMoney(total)} of {formatMoney(total)}</span>
          </>
        ) : left === 0 ? "Pick a category for each part." : left > 0 ? `${formatMoney(left)} left to assign.` : `${formatMoney(-left)} too much.`}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button className="h-11" disabled={busy || !ready} onClick={() => save(numbers)}>Save split</Button>
        <Button variant="ghost" className="h-11 text-primary" disabled={busy} onClick={() => setParts([...parts, blank])}>+ Add a part</Button>
        {saved.length > 0 && (
          <Button variant="ghost" className="h-11" disabled={busy} onClick={() => { setParts([blank, blank]); save([]); }}>Remove split</Button>
        )}
        <Button variant="ghost" className="h-11" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
      </div>
      <FormMessage state={message} />
    </div>
  );
}
