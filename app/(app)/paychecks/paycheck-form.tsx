"use client";

import { useActionState, useState } from "react";
import { logPaycheck } from "./actions";
import type { Account } from "@/lib/types";
import { formatMoney } from "@/lib/format";
import { grossPay, netPay } from "@/lib/paycheck-math";
import { Field, FormMessage, fieldClass, type ActionState } from "@/components/form";
import { Select } from "@/components/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function PaycheckForm(props: {
  accounts: Pick<Account, "id" | "name" | "type">[];
  today: string;
  hourlyRate: number;
  takeHomePercent: number;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(logPaycheck, null);
  const [hours, setHours] = useState("");
  const [net, setNet] = useState("");

  const gross = grossPay(Number(hours) || 0, props.hourlyRate);
  const preview = netPay(gross, props.takeHomePercent, Number(net) || null);
  const defaultAccount = props.accounts.find((a) => a.type === "checking")?.id ?? props.accounts[0]?.id;

  if (props.accounts.length === 0) {
    return <p className="text-sm text-muted-foreground">Add your checking account first (More → Accounts).</p>;
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Pay date" htmlFor="pay_date">
          <Input id="pay_date" name="pay_date" type="date" defaultValue={props.today} required className={fieldClass} />
        </Field>
        <Field label="Hours" htmlFor="hours_worked">
          <Input id="hours_worked" name="hours_worked" type="number" step="0.01" min="0.25" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} required className={fieldClass} />
        </Field>
      </div>

      <Field
        label="Net pay from your pay stub"
        htmlFor="net_amount"
        hint={`Leave blank if you don't have it yet. We'll estimate ${props.takeHomePercent}% of gross.`}
      >
        <Input id="net_amount" name="net_amount" type="number" step="0.01" min="0" inputMode="decimal" value={net} onChange={(e) => setNet(e.target.value)} placeholder="e.g. 712.40" className={fieldClass} />
      </Field>

      <Field label="Deposited to" htmlFor="account_id">
        <Select id="account_id" name="account_id" defaultValue={defaultAccount}>
          {props.accounts.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </Select>
      </Field>

      {gross > 0 && (
        <p className="text-sm text-muted-foreground">
          Gross {formatMoney(gross)} ({hours} h × {formatMoney(props.hourlyRate)}) → take-home{" "}
          <span className="font-medium text-foreground">{formatMoney(preview.net)}</span>
          {preview.estimated && " (estimated)"}
        </p>
      )}

      <Button type="submit" disabled={pending} className="h-11 text-base">
        {pending ? "Saving…" : "Log paycheck"}
      </Button>
      <FormMessage state={state} />
    </form>
  );
}
