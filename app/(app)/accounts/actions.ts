"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { ACCOUNT_TYPES } from "@/lib/types";
import { firstError, formObject, money, optionalInt, optionalNumber, optionalText } from "@/lib/form-data";
import type { ActionState } from "@/components/form";

const accountSchema = z.object({
  id: optionalText,
  name: z.string().trim().min(1, "Give the account a name"),
  type: z.enum(ACCOUNT_TYPES),
  // Security rule: only ever the last 4 digits, never a full card number.
  last4: z.preprocess((v) => (v === "" ? undefined : v), z.string().regex(/^\d{4}$/, "Only the last 4 digits").optional()),
  statement_closing_day: optionalInt(1, 31),
  payment_due_day: optionalInt(1, 31),
  credit_limit: optionalNumber,
  current_balance: money,
  last_statement_balance: optionalNumber,
  last_statement_date: optionalText,
});

export async function saveAccount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = accountSchema.safeParse(formObject(formData));
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };

  const { id, ...fields } = parsed.data;
  const isCredit = fields.type === "credit";
  const row = {
    name: fields.name,
    type: fields.type,
    last4: fields.last4 ?? null,
    statement_closing_day: isCredit ? (fields.statement_closing_day ?? null) : null,
    payment_due_day: isCredit ? (fields.payment_due_day ?? null) : null,
    credit_limit: isCredit ? (fields.credit_limit ?? null) : null,
    current_balance: fields.current_balance,
    last_statement_balance: isCredit ? (fields.last_statement_balance ?? null) : null,
    last_statement_date: isCredit ? (fields.last_statement_date ?? null) : null,
  };

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("accounts").update(row).eq("id", id)
    : await supabase.from("accounts").insert(row);
  if (error) return { ok: false, message: error.message };

  redirect("/accounts");
}

export async function deleteAccount(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("accounts").delete().eq("id", String(formData.get("id")));
  if (error) throw error;
  redirect("/accounts");
}
