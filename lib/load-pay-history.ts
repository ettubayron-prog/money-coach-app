import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { payHistory } from "./next-steps";

// Same limit on both, so a linked deposit is always matched to its logged paycheck.
export async function loadPayHistory(supabase: SupabaseClient<Database>) {
  const [logged, deposits] = await Promise.all([
    supabase.from("paychecks").select("pay_date, net_amount, transaction_id").order("pay_date", { ascending: false }).limit(60),
    supabase.from("transactions").select("id, date, amount, original_description").eq("type", "income").eq("merchant", "Paycheck").order("date", { ascending: false }).limit(60),
  ]);
  if (logged.error) throw logged.error;
  if (deposits.error) throw deposits.error;
  return payHistory(logged.data, deposits.data);
}
