"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { firstError, formObject } from "@/lib/form-data";
import { nextOccurrence } from "@/lib/schedule";
import type { ActionState } from "@/components/form";

const paymentSchema = z.object({
  name: z.string().trim().min(1, "What's the payment for?").max(60),
  amount: z.coerce.number().positive("Enter an amount").max(100000),
  frequency: z.enum(["monthly", "yearly", "once"]),
  next_due_date: z.iso.date("Pick the due date"),
  account_id: z.preprocess((v) => (v === "" ? null : v), z.uuid().nullable()),
});

export async function addPayment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = paymentSchema.safeParse(formObject(formData));
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("scheduled_payments").insert(parsed.data);
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: `${parsed.data.name} added. You'll get emails 7 and 2 days before it's due.` };
}

// "Paid": monthly/yearly move to the next date; one-time payments disappear.
export async function markPaid(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  const { data: p } = await supabase.from("scheduled_payments").select("frequency, next_due_date").eq("id", id.data).single();
  if (!p) return;
  const next = nextOccurrence(p.next_due_date, p.frequency);
  if (next) await supabase.from("scheduled_payments").update({ next_due_date: next }).eq("id", id.data);
  else await supabase.from("scheduled_payments").delete().eq("id", id.data);
  refresh();
}

export async function deletePayment(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  await supabase.from("scheduled_payments").delete().eq("id", id.data);
  refresh();
}
