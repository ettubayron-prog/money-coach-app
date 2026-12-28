import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { payHistory } from "./next-steps";

// Payroll deposits, plus DailyPay's payday ones, which older syncs saved under the employer's
// name. Advances are left out here too, so they can't fill up the limit.
const PAY_DEPOSITS =
  "and(merchant.eq.Paycheck,original_description.not.ilike.*DAILYPAY*,original_description.not.ilike.*DAILY PAY*)," +
  "and(original_description.ilike.*DAILY*PAY*,original_description.ilike.*TARGET*)";

// Same limit on both, so a linked deposit is always matched to its logged paycheck.
export async function loadPayHistory(supabase: SupabaseClient<Database>) {
  const [logged, deposits] = await Promise.all([
    supabase.from("paychecks").select("pay_date, net_amount, transaction_id").order("pay_date", { ascending: false }).limit(60),
    supabase.from("transactions").select("id, date, amount, original_description").eq("type", "income").or(PAY_DEPOSITS).order("date", { ascending: false }).limit(60),
  ]);
  if (logged.error) throw logged.error;
  if (deposits.error) throw deposits.error;
  return payHistory(logged.data, deposits.data);
}
