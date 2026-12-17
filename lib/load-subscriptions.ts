import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { addDays } from "./dates";
import { findSubscriptions } from "./recurring";

// Subscriptions found in the last ~13 months of spending, next charge first.
export async function loadSubscriptions(supabase: SupabaseClient<Database>, today: string, userId?: string) {
  let query = supabase
    .from("transactions")
    .select("date, merchant, amount, original_description")
    .eq("type", "expense")
    .gte("date", addDays(today, -400))
    .lte("date", today)
    .limit(10000);
  // The cron client skips row security, so it has to say whose rows.
  if (userId) query = query.eq("user_id", userId);
  const { data, error } = await query;
  if (error) throw error;
  return findSubscriptions(
    data.map((t) => ({ date: t.date, merchant: t.merchant, amount: t.amount, description: t.original_description })),
    today
  ).sort((a, b) => a.nextDate.localeCompare(b.nextDate));
}
