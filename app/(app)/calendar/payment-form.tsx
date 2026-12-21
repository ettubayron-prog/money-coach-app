"use client";

import { useActionState } from "react";
import { addPayment } from "./actions";
import { Field, FormMessage, fieldClass, type ActionState } from "@/components/form";
import { Select } from "@/components/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function PaymentForm({ accounts, today }: { accounts: { id: string; name: string }[]; today: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addPayment, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <h2 className="font-medium">Add a payment to remember</h2>
      <Field label="What for?" htmlFor="pay_name">
        <Input id="pay_name" name="name" placeholder="Phone bill" required className={fieldClass} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Amount" htmlFor="pay_amount">
          <Input id="pay_amount" name="amount" type="number" min="0.01" step="0.01" inputMode="decimal" required className={fieldClass} />
        </Field>
        <Field label="Repeats" htmlFor="pay_freq">
          <Select id="pay_freq" name="frequency" defaultValue="monthly">
            <option value="monthly">Every month</option>
            <option value="yearly">Every year</option>
            <option value="once">Just once</option>
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Next due" htmlFor="pay_date">
          <Input id="pay_date" name="next_due_date" type="date" defaultValue={today} required className={fieldClass} />
        </Field>
        <Field label="Paid from" htmlFor="pay_account">
          <Select id="pay_account" name="account_id" defaultValue={accounts[0]?.id ?? ""}>
            <option value="">Not sure</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Button type="submit" disabled={pending} className="h-11 text-base">
        {pending ? "Adding…" : "Add payment"}
      </Button>
      <FormMessage state={state} />
    </form>
  );
}
