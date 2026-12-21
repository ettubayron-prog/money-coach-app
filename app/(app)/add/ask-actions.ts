"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { learnKey } from "@/lib/rules";

// "Always ask me for this merchant": a rule with no category.
export async function setAlwaysAsk(merchant: string, description: string, on: boolean) {
  const key = learnKey(merchant.slice(0, 200), description.slice(0, 200));
  if (!key) return { ok: true, message: "You're always asked for this one." };
  const supabase = await createClient();
  const { error } = on
    ? await supabase
        .from("categorization_rules")
        .upsert({ text_pattern: key, category_id: null, updated_at: new Date().toISOString() }, { onConflict: "user_id,text_pattern" })
    : await supabase.from("categorization_rules").delete().eq("text_pattern", key).is("category_id", null);
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: on ? "Saved. You'll be asked every time." : "Saved. Your next pick will be remembered." };
}
