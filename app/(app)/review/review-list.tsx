"use client";

import { DEMO } from "@/lib/demo-mode";
import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SplitEditor } from "@/components/split-editor";
import { FormMessage } from "@/components/form";
import { Select } from "@/components/select";
import { formatMoney } from "@/lib/format";
import { formatShortDate } from "@/lib/dates";
import { acceptAllGuesses, chooseCategory, sortPending, type ReviewResult } from "./actions";

type Category = { id: string; name: string };
type Row = {
  id: string;
  date: string;
  merchant: string;
  description: string;
  amount: number;
  account: string;
  guessId: string | null;
};

export function ReviewList({ rows, categories }: { rows: Row[]; categories: Category[] }) {
  const [message, setMessage] = useState<ReviewResult | null>(null);
  const [busy, startTransition] = useTransition();
  const run = (action: () => Promise<ReviewResult>) => startTransition(async () => setMessage(await action()));

  const guessed = rows.filter((r) => r.guessId).length;
  const blank = rows.length - guessed;

  if (rows.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <FormMessage state={message} />
        <p className="rounded-2xl bg-card shadow-sm p-4 text-sm text-muted-foreground">All caught up. Nothing to review.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3" aria-busy={busy}>
      <FormMessage state={message} />
      <div className="flex flex-wrap gap-2">
        {guessed > 1 && (
          <Button variant="outline" disabled={busy} onClick={() => run(acceptAllGuesses)}>
            Accept all {guessed} guesses
          </Button>
        )}
        {blank > 0 && (
          <Button variant="outline" disabled={busy} onClick={() => run(sortPending)}>
            Sort {blank} with {DEMO ? "fixed rules" : "AI"}
          </Button>
        )}
      </div>

      <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
        {rows.map((r) => {
          const guess = categories.find((c) => c.id === r.guessId);
          return (
            <li key={r.id} className="flex flex-col gap-2 p-3">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.merchant}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatShortDate(r.date)} · {r.account}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{r.description}</p>
                </div>
                <p className="font-medium tabular-nums">{formatMoney(r.amount)}</p>
              </div>
              {/* Two equal halves, so a long category name can't squeeze the menu. */}
              <div className="grid grid-cols-2 gap-2">
                {guess && (
                  <Button
                    className="h-11 min-w-0 justify-start text-base"
                    disabled={busy}
                    onClick={() => run(() => chooseCategory(r.id, guess.id))}
                    aria-label={`${r.merchant} is ${guess.name}`}
                  >
                    <Check aria-hidden />
                    <span className="truncate">{guess.name}</span>
                  </Button>
                )}
                <Select
                  aria-label={`Category for ${r.merchant}`}
                  disabled={busy}
                  value=""
                  onChange={(v) => v && run(() => chooseCategory(r.id, v))}
                  className={guess ? "min-w-0" : "col-span-2"}
                >
                  <option value="">{guess ? "Something else…" : "Pick a category…"}</option>
                  {categories
                    .filter((c) => c.id !== guess?.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </Select>
              </div>
              <SplitEditor transactionId={r.id} total={r.amount} categories={categories} splits={[]} merchant={r.merchant} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
