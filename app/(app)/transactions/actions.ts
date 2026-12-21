"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const input = z.object({
  transactionId: z.uuid(),
  parts: z.array(z.object({ category_id: z.uuid(), amount: z.number().positive().multipleOf(0.01) })).max(20),
});

// The database checks that the parts add up and belong to you (set_splits).
export async function saveSplits(transactionId: string, parts: { category_id: string; amount: number }[]) {
  const parsed = input.safeParse({ transactionId, parts });
  if (!parsed.success) return { ok: false, message: "Each part needs a category and an amount." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_splits", { p_transaction_id: transactionId, p_splits: parsed.data.parts });
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: parts.length ? "Split saved." : "Split removed." };
}
