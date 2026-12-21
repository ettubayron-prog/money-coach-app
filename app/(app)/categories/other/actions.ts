"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { learnKey } from "@/lib/rules";

const input = z.object({ category_id: z.uuid(), from: z.uuid() });

// Moves every purchase from one store out of "Other", and remembers it for next time.
export async function moveMerchant(formData: FormData) {
  const parsed = input.extend({ merchant: z.string().min(1) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { category_id, from, merchant } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("transactions").update({ category_id, needs_review: false }).eq("type", "expense").eq("category_id", from).eq("merchant", merchant);
  if (error) throw error;
  // Zelle and big stores get no rule from here.
  const key = learnKey(merchant, "");
  // An "always ask" rule stays as it is.
  const asking = key ? await supabase.from("categorization_rules").select("id").eq("text_pattern", key).is("category_id", null) : null;
  if (asking?.error) throw asking.error;
  if (key && !asking?.data.length) {
    const { error: ruleError } = await supabase
      .from("categorization_rules")
      .upsert({ text_pattern: key, category_id, updated_at: new Date().toISOString() }, { onConflict: "user_id,text_pattern" });
    if (ruleError) throw ruleError;
  }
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
