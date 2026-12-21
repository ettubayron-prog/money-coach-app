"use client";

import { useActionState, useState } from "react";
import { saveAccount } from "./actions";
import { ACCOUNT_TYPES, ACCOUNT_TYPE_LABELS, type Account, type AccountType } from "@/lib/types";
import { Field, FormMessage, fieldClass, type ActionState } from "@/components/form";
import { Select } from "@/components/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function AccountForm({ account }: { account?: Account }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveAccount, null);
  const [type, setType] = useState<AccountType>((account?.type as AccountType) ?? "checking");
  const isCredit = type === "credit";

  return (
    <form action={action} className="flex flex-col gap-4">
      {account && <input type="hidden" name="id" value={account.id} />}

      <Field label="Name" htmlFor="name">
        <Input id="name" name="name" defaultValue={account?.name} placeholder="Chase checking" required className={fieldClass} />
      </Field>

      <Field label="Type" htmlFor="type">
        <Select id="type" name="type" value={type} onChange={(v) => setType(v as AccountType)}>
          {ACCOUNT_TYPES.map((t) => (
            <option key={t} value={t}>{ACCOUNT_TYPE_LABELS[t]}</option>
          ))}
        </Select>
      </Field>

      <Field label="Last 4 digits (optional)" htmlFor="last4" hint="Never enter the full card or account number.">
        <Input id="last4" name="last4" defaultValue={account?.last4 ?? ""} inputMode="numeric" maxLength={4} pattern="\d{4}" className={fieldClass} />
      </Field>

      <Field
        label={isCredit ? "Current balance owed" : "Current balance"}
        htmlFor="current_balance"
        hint="Copy it from the Chase app. Entries you add here keep it up to date."
      >
        <Input id="current_balance" name="current_balance" type="number" step="0.01" inputMode="decimal" defaultValue={account?.current_balance ?? 0} required className={fieldClass} />
      </Field>

      {isCredit && (
        <>
          <Field label="Credit limit" htmlFor="credit_limit">
            <Input id="credit_limit" name="credit_limit" type="number" step="0.01" min="1" inputMode="decimal" defaultValue={account?.credit_limit ?? ""} required className={fieldClass} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Statement closes on day" htmlFor="statement_closing_day">
              <Input id="statement_closing_day" name="statement_closing_day" type="number" min="1" max="31" inputMode="numeric" defaultValue={account?.statement_closing_day ?? ""} required className={fieldClass} />
            </Field>
            <Field label="Payment due on day" htmlFor="payment_due_day">
              <Input id="payment_due_day" name="payment_due_day" type="number" min="1" max="31" inputMode="numeric" defaultValue={account?.payment_due_day ?? ""} required className={fieldClass} />
            </Field>
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">
            Both are on your Chase statement. Closing day = when the statement is made. Due day = deadline to pay it.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Last statement balance" htmlFor="last_statement_balance">
              <Input id="last_statement_balance" name="last_statement_balance" type="number" step="0.01" inputMode="decimal" defaultValue={account?.last_statement_balance ?? ""} className={fieldClass} />
            </Field>
            <Field label="Statement date" htmlFor="last_statement_date">
              <Input id="last_statement_date" name="last_statement_date" type="date" defaultValue={account?.last_statement_date ?? ""} className={fieldClass} />
            </Field>
          </div>
        </>
      )}

      <Button type="submit" disabled={pending} className="h-11 text-base">
        {pending ? "Saving…" : account ? "Save changes" : "Add account"}
      </Button>
      <FormMessage state={state} />
    </form>
  );
}
