"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { setCategoryAndLearn, sortTransactions } from "@/lib/categorize";

export type ReviewResult = { ok: boolean; message: string };

// One tap in To review (or a category change on Transactions).
export async function chooseCategory(transactionId: string, categoryId: string): Promise<ReviewResult> {
  const ids = z.object({ transactionId: z.uuid(), categoryId: z.uuid() }).safeParse({ transactionId, categoryId });
  if (!ids.success) return { ok: false, message: "Pick a category." };
  const supabase = await createClient();
  try {
    const { merchant, alsoSorted } = await setCategoryAndLearn(supabase, transactionId, categoryId);
    refresh();
    return {
      ok: true,
      message: `Saved. From now on ${merchant} is sorted the same way automatically.${alsoSorted ? ` ${alsoSorted} more from ${merchant} sorted too.` : ""}`,
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Couldn't save that." };
  }
}

// "Accept all": every Claude guess on the screen is right.
export async function acceptAllGuesses(): Promise<ReviewResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .select("id, merchant, category_id")
    .eq("type", "expense")
    .eq("needs_review", true)
    .not("category_id", "is", null)
    .limit(500);
  if (error) return { ok: false, message: error.message };
  try {
    // One per merchant is enough: it also sorts the others from that merchant.
    const done = new Set<string>();
    for (const t of data) {
      if (done.has(t.merchant)) continue;
      done.add(t.merchant);
      await setCategoryAndLearn(supabase, t.id, t.category_id!);
    }
    refresh();
    return { ok: true, message: `Accepted ${data.length}. ${done.size} merchants will be sorted automatically from now on.` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Couldn't save that." };
  }
}

// "Sort with AI": for purchases that are still blank (e.g. Claude was unavailable).
export async function sortPending(): Promise<ReviewResult> {
  const supabase = await createClient();
  try {
    const r = await sortTransactions(supabase);
    refresh();
    if (r.aiError) return { ok: false, message: r.aiError };
    const sorted = r.byRule + r.byAi;
    const parts = [];
    if (sorted) parts.push(`Sorted ${sorted}.`);
    if (r.toReview) parts.push(`Claude made a guess for ${r.toReview === 1 ? "1 purchase" : `${r.toReview} purchases`} but isn't sure. Check below.`);
    return { ok: true, message: parts.join(" ") || "Nothing to sort." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Couldn't sort right now." };
  }
}
