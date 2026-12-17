"use client";

import { useState } from "react";
import { payoff } from "@/lib/card";
import { formatMoney } from "@/lib/format";
import { Field, fieldClass } from "@/components/form";
import { Input } from "@/components/ui/input";

// "What if I don't pay it all?" Type your APR from the statement.
export function PayoffCalculator({ balance }: { balance: number }) {
  const [v, setV] = useState({ balance: balance > 0 ? String(balance) : "", apr: "", payment: "" });
  const owed = Number(v.balance);
  const pay = Number(v.payment);
  const ready = owed > 0 && v.apr !== "" && pay > 0;
  const r = ready ? payoff(owed, Number(v.apr), pay) : null;
  const input = (key: keyof typeof v, label: string, placeholder: string) => (
    <Field label={label} htmlFor={`payoff_${key}`}>
      <Input id={`payoff_${key}`} type="number" min="0" step="0.01" inputMode="decimal" placeholder={placeholder} value={v[key]} onChange={(e) => setV({ ...v, [key]: e.target.value })} className={fieldClass} />
    </Field>
  );
  return (
    <details className="rounded-2xl bg-card p-4 shadow-sm">
      <summary className="cursor-pointer text-sm font-medium">What if I don&apos;t pay it all?</summary>
      <div className="mt-3 flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2">
          {input("balance", "I owe", "200")}
          {input("apr", "APR %", "28")}
          {input("payment", "Per month", "25")}
        </div>
        <p className="text-sm" role="status">
          {!ready ? (
            <span className="text-muted-foreground">Your APR is on your card statement.</span>
          ) : r ? (
            <>
              Paid off in <strong>{r.months} {r.months === 1 ? "month" : "months"}</strong>, with <strong>{formatMoney(r.interest)}</strong> in interest.
            </>
          ) : (
            <span className="text-destructive">That payment doesn&apos;t cover the interest, so it would never be paid off.</span>
          )}
        </p>
        <p className="text-xs text-muted-foreground">An estimate with no new purchases. Banks count interest by day, so theirs differs a little.</p>
      </div>
    </details>
  );
}
