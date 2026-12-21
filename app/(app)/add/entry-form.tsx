"use client";

import { useActionState, useState } from "react";
import { addEntry } from "./actions";
import type { Account, Category } from "@/lib/types";
import { Field, FormMessage, fieldClass, type ActionState } from "@/components/form";
import { Select } from "@/components/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function EntryForm(props: {
  accounts: Pick<Account, "id" | "name" | "type">[];
  categories: Pick<Category, "id" | "name">[];
  today: string;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addEntry, null);
  const [type, setType] = useState<"expense" | "income">("expense");
  // Most spending goes on the credit card (that's what builds credit).
  const defaultAccount = props.accounts.find((a) => a.type === "credit")?.id ?? props.accounts[0]?.id;

  if (props.accounts.length === 0) {
    return <p className="text-sm text-muted-foreground">Add an account first (More → Accounts).</p>;
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="type" value={type} />
      <div className="grid grid-cols-2 rounded-2xl bg-muted p-1" role="radiogroup" aria-label="Type">
        {(["expense", "income"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={type === t}
            onClick={() => setType(t)}
            className={cn("h-11 rounded-xl text-sm capitalize", type === t ? "bg-card font-medium" : "text-muted-foreground")}
          >
            {t === "expense" ? "Spent" : "Received"}
          </button>
        ))}
      </div>

      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-2xl text-muted-foreground">$</span>
        <Input
          name="amount"
          type="number"
          step="0.01"
          min="0.01"
          inputMode="decimal"
          placeholder="0.00"
          aria-label="Amount"
          required
          className="h-16 pl-8 text-3xl tabular-nums md:text-3xl"
        />
      </div>

      <Field label="What for?" htmlFor="description">
        <Input id="description" name="description" placeholder="Chipotle" required autoComplete="off" className={fieldClass} />
      </Field>

      {type === "expense" && (
        <Field label="Category" htmlFor="category_id" hint="Leave on “Sort it for me” and it goes to the review inbox.">
          <Select id="category_id" name="category_id" defaultValue="">
            <option value="">Sort it for me</option>
            {props.categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </Field>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Account" htmlFor="account_id">
          <Select id="account_id" name="account_id" defaultValue={defaultAccount}>
            {props.accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Date" htmlFor="date">
          <Input id="date" name="date" type="date" defaultValue={props.today} required className={fieldClass} />
        </Field>
      </div>

      <Button type="submit" disabled={pending} className="h-12 bg-foreground text-base text-background hover:bg-foreground/90">
        {pending ? "Saving…" : "Save"}
      </Button>
      <FormMessage state={state} check />
    </form>
  );
}
