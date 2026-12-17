"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { recordPaycheck, deletePaycheck } from "@/lib/paychecks";
import { formatMoney } from "@/lib/format";
import { firstError, formObject, optionalNumber } from "@/lib/form-data";
import type { ActionState } from "@/components/form";

const paycheckSchema = z.object({
  pay_date: z.iso.date("Pick the pay date"),
  hours_worked: z.coerce.number().positive("Enter the hours on this paycheck").max(200),
  net_amount: optionalNumber,
  account_id: z.uuid("Pick the account it was deposited to"),
});

export async function logPaycheck(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = paycheckSchema.safeParse(formObject(formData));
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const p = parsed.data;

  const supabase = await createClient();
  try {
    const result = await recordPaycheck(supabase, {
      payDate: p.pay_date,
      hours: p.hours_worked,
      realNet: p.net_amount,
      accountId: p.account_id,
    });
    refresh();
    const parts = [`Saved: ${formatMoney(result.net)} take-home from ${formatMoney(result.gross)} gross.`];
    if (result.matchedDeposit) parts.push("It matched a deposit already imported from your bank, so it isn't counted twice.");
    if (result.estimated) parts.push("Net was estimated. When you get the stub, delete this one and log it again with the real net.");
    if (result.newPercent) parts.push(`Your take-home default is now ${result.newPercent}%.`);
    return { ok: true, message: parts.join(" ") };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Couldn't save the paycheck." };
  }
}

export async function removePaycheck(formData: FormData) {
  const supabase = await createClient();
  await deletePaycheck(supabase, String(formData.get("id")));
  refresh();
}
