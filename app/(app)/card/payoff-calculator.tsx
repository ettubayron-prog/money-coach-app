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
    <div className="flex flex-col gap-2">
      <h2 className="section-label">Pay it off</h2>
      <div className="flex flex-col gap-3 rounded-2xl bg-card p-4">
        {input("payment", "If I pay each month", "25")}
        <div className="grid grid-cols-2 gap-2">
          {input("balance", "I owe", "200")}
          {input("apr", "APR %", "28")}
        </div>
        <div role="status">
          {!ready ? (
            <p className="text-sm text-muted-foreground">Your APR is on your card statement.</p>
          ) : r === "over 50 years" ? (
            <p className="text-sm text-warning">At that payment it would take more than 50 years.</p>
          ) : r ? (
            <dl className="flex flex-col gap-1 text-[15px]">
              <div className="flex justify-between"><dt className="text-muted-foreground">Paid off in</dt><dd>{r.months} {r.months === 1 ? "month" : "months"}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Interest</dt><dd className="amount">{formatMoney(r.interest)}</dd></div>
            </dl>
          ) : (
            <p className="text-sm text-warning">That payment doesn&apos;t cover the interest, so it would never be paid off.</p>
          )}
        </div>
        <p className="text-xs text-muted-foreground">An estimate with no new purchases. Banks count interest by day, so theirs differs a little.</p>
      </div>
    </div>
  );
}
