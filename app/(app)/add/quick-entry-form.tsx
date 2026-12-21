"use client";

import { useActionState, useState, useTransition } from "react";
import { quickEntry, type QuickState, type Saved } from "./quick-actions";
import { setAlwaysAsk } from "./ask-actions";
import { CategoryPicker } from "../transactions/category-picker";
import { SplitEditor } from "@/components/split-editor";
import { FormMessage } from "@/components/form";
import { SuccessCheck } from "@/components/success-check";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import { formatDay } from "@/lib/dates";

export function QuickEntryForm({ categories }: { categories: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<QuickState, FormData>(quickEntry, null);
  const [dismissed, setDismissed] = useState("");
  const saved = state?.saved && state.saved.id !== dismissed ? state.saved : null;
  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="flex flex-col gap-2">
        <label htmlFor="quick" className="text-sm text-muted-foreground">Type it the way you&apos;d say it</label>
        <div className="flex gap-2">
          <Input id="quick" name="text" placeholder="12 chipotle credit" autoComplete="off" enterKeyHint="send" className="amount h-12 text-base" />
          <Button type="submit" disabled={pending} className="h-12 px-5 text-base">
            {pending ? "…" : "Go"}
          </Button>
        </div>
        {!saved && <FormMessage state={state} check />}
      </form>
      {saved && <SavedCard key={saved.id} saved={saved} message={state!.message} categories={categories} onDone={() => setDismissed(saved.id)} />}
    </div>
  );
}

function SavedCard({ saved, message, categories, onDone }: {
  saved: Saved;
  message: string;
  categories: { id: string; name: string }[];
  onDone: () => void;
}) {
  const [ask, setAsk] = useState(saved.alwaysAsk);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, startTransition] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 rounded-2xl bg-card p-4">
        <div className="flex items-start justify-between gap-3 border-b border-divider pb-3">
          <div className="min-w-0">
            <p className="truncate font-semibold">{saved.merchant}</p>
            <p className="text-xs text-muted-foreground">{formatDay(saved.date)} · {saved.account}</p>
          </div>
          <p className="text-2xl font-semibold tabular-nums">{formatMoney(saved.amount)}</p>
        </div>
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><SuccessCheck />{message}</p>
        {saved.type === "expense" && (
          <>
            <CategoryPicker transactionId={saved.id} value={saved.categoryId} categories={categories} label={saved.merchant} />
            <SplitEditor transactionId={saved.id} total={saved.amount} categories={categories} splits={[]} merchant={saved.merchant} keepOpen />
          </>
        )}
      </div>
      {saved.type === "expense" && (
        <>
          {/* Reading receipts isn't built yet. */}
          <p className="rounded-2xl bg-card px-4 py-3 text-sm text-muted-foreground">Split from a receipt photo (coming soon)</p>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={ask}
              disabled={busy || saved.askLocked}
              onChange={(e) => {
                const on = e.target.checked;
                setAsk(on);
                startTransition(async () => setResult(await setAlwaysAsk(saved.merchant, saved.description, on)));
              }}
              className="size-5 accent-primary"
            />
            Always ask me for {saved.merchant}. Don&apos;t save a rule.
          </label>
          <FormMessage state={result} />
        </>
      )}
      <Button type="button" onClick={onDone} className="h-12 bg-foreground text-base text-background hover:bg-foreground/90">
        Done
      </Button>
    </div>
  );
}
