"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { addManualTransaction } from "@/lib/ledger";
import { sortTransactions } from "@/lib/categorize";
import { formatMoney } from "@/lib/format";
import { firstError, formObject } from "@/lib/form-data";
import type { ActionState } from "@/components/form";

const entrySchema = z.object({
  amount: z.coerce.number().positive("Enter an amount above $0").max(100000),
  description: z.string().trim().min(1, "What was it for?").max(120),
  type: z.enum(["expense", "income"]),
  category_id: z.preprocess((v) => (v === "" ? null : v), z.uuid().nullable()),
  account_id: z.uuid("Pick an account"),
  date: z.iso.date(),
});

export async function addEntry(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = entrySchema.safeParse(formObject(formData));
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const e = parsed.data;

  const supabase = await createClient();
  try {
    const tx = await addManualTransaction(supabase, {
      accountId: e.account_id,
      date: e.date,
      amount: e.amount,
      type: e.type,
      description: e.description,
      categoryId: e.type === "expense" ? e.category_id : null,
      // No category picked → "Sort it for me": your rules, then Claude.
      needsReview: e.type === "expense" && !e.category_id,
    });
    let note = "";
    if (e.type === "expense" && !e.category_id) {
      const sorted = await sortTransactions(supabase, { ids: [tx.id] });
      const { data } = await supabase.from("transactions").select("needs_review, categories(name)").eq("id", tx.id).single();
      const name = data?.categories?.name;
      note = data?.needs_review
        ? ` · ${name ? `${name}? ` : ""}Check it in the Review tab.`
        : ` · ${name}${sorted.byRule ? " (your rule)" : ""}`;
    }
    refresh();
    return { ok: true, message: `Saved ${formatMoney(tx.amount)} · ${tx.merchant}${note}` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "Couldn't save." };
  }
}
