"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { ruleKey } from "@/lib/categorize";

const input = z.object({ category_id: z.uuid(), from: z.uuid() });

// Moves every purchase from one store out of "Other", and remembers it for next time.
export async function moveMerchant(formData: FormData) {
  const parsed = input.extend({ merchant: z.string().min(1) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { category_id, from, merchant } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("transactions").update({ category_id, needs_review: false }).eq("type", "expense").eq("category_id", from).eq("merchant", merchant);
  if (error) throw error;
  const { error: ruleError } = await supabase
    .from("categorization_rules")
    .upsert({ text_pattern: ruleKey(merchant), category_id, updated_at: new Date().toISOString() }, { onConflict: "user_id,text_pattern" });
  if (ruleError) throw ruleError;
  refresh();
}

// Moves a single purchase. No rule: a store like Target sells a bit of everything.
export async function moveOne(formData: FormData) {
  const parsed = input.extend({ id: z.uuid() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { category_id, from, id } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("transactions").update({ category_id, needs_review: false }).eq("id", id).eq("category_id", from);
  if (error) throw error;
  refresh();
}
