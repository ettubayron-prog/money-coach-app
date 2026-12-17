import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { addManualTransaction, deleteTransaction, updateTransactionAmount } from "./ledger";
import { addDays } from "./dates";
import { grossPay, isSamePaycheck, learnedTakeHomePercent, netPay } from "./paycheck-math";

type Client = SupabaseClient<Database>;

// Records a paycheck: a row in `paychecks` plus an income transaction in the
// deposit account. Used by the Paychecks screen and "got paid 26 hours".
// If the bank deposit was already imported, the paycheck is attached to it
// instead of adding the same money a second time.
export async function recordPaycheck(
  supabase: Client,
  input: { payDate: string; hours: number; realNet?: number | null; accountId: string }
) {
  const { data: settings, error } = await supabase
    .from("user_settings")
    .select("hourly_rate, take_home_percent")
    .single();
  if (error) throw error;

  const gross = grossPay(input.hours, settings.hourly_rate);
  const guess = netPay(gross, settings.take_home_percent, input.realNet);

  const deposit = await findImportedDeposit(supabase, input.accountId, input.payDate, guess.net);
  let transactionId: string;
  let net = guess.net;
  let estimated = guess.estimated;

  if (deposit) {
    // The bank deposit is your real take-home, so it beats an estimate.
    if (estimated) {
      net = deposit.amount;
      estimated = false;
    }
    const { error: linkError } = await supabase
      .from("transactions")
      .update({ merchant: "Paycheck", needs_review: false })
      .eq("id", deposit.id);
    if (linkError) throw linkError;
    transactionId = deposit.id;
  } else {
    const tx = await addManualTransaction(supabase, {
      accountId: input.accountId,
      date: input.payDate,
      amount: net,
      type: "income",
      description: `Paycheck · ${input.hours} h`,
      merchant: "Paycheck",
    });
    transactionId = tx.id;
  }

  const { error: insertError } = await supabase.from("paychecks").insert({
    pay_date: input.payDate,
    hours_worked: input.hours,
    gross_amount: gross,
    net_amount: net,
    net_is_estimated: estimated,
    account_id: input.accountId,
    transaction_id: transactionId,
  });
  if (insertError) throw insertError;

  const newPercent = estimated ? null : await relearnTakeHome(supabase);
  return { gross, net, estimated, newPercent, matchedDeposit: Boolean(deposit) };
}

// An imported income transaction in this account, within 3 days and 20% of
// the expected net, that isn't already attached to another paycheck.
async function findImportedDeposit(supabase: Client, accountId: string, payDate: string, expectedNet: number) {
  const { data, error } = await supabase
    .from("transactions")
    .select("id, date, amount")
    .eq("account_id", accountId)
    .eq("type", "income")
    .not("import_id", "is", null)
    .gte("date", addDays(payDate, -3))
    .lte("date", addDays(payDate, 3));
  if (error) throw error;
  if (data.length === 0) return null;

  const { data: linked, error: linkedError } = await supabase
    .from("paychecks")
    .select("transaction_id")
    .in("transaction_id", data.map((t) => t.id));
  if (linkedError) throw linkedError;
  const taken = new Set(linked.map((p) => p.transaction_id));

  return (
    data
      .filter((t) => !taken.has(t.id) && isSamePaycheck(t, { date: payDate, amount: expectedNet }))
      .sort((a, b) => Math.abs(a.amount - expectedNet) - Math.abs(b.amount - expectedNet))[0] ?? null
  );
}

// Called by the importer when a bank deposit matches a paycheck you logged
// with an estimated net: the real amount from the bank replaces the estimate.
export async function replaceEstimatedNet(supabase: Client, transactionId: string, realNet: number) {
  const { data: paycheck, error } = await supabase
    .from("paychecks")
    .select("id, pay_date, net_is_estimated")
    .eq("transaction_id", transactionId)
    .maybeSingle();
  if (error) throw error;
  if (!paycheck?.net_is_estimated) return null;

  await updateTransactionAmount(supabase, transactionId, realNet);
  const { error: updateError } = await supabase
    .from("paychecks")
    .update({ net_amount: realNet, net_is_estimated: false })
    .eq("id", paycheck.id);
  if (updateError) throw updateError;
  await relearnTakeHome(supabase);
  return { payDate: paycheck.pay_date, net: realNet };
}

// After 2+ paychecks with real net amounts, the default take-home % becomes
// your real average (from the last 8 real ones).
async function relearnTakeHome(supabase: Client): Promise<number | null> {
  const { data, error } = await supabase
    .from("paychecks")
    .select("gross_amount, net_amount, net_is_estimated")
    .eq("net_is_estimated", false)
    .order("pay_date", { ascending: false })
    .limit(8);
  if (error) throw error;

  const percent = learnedTakeHomePercent(data);
  if (percent === null) return null;
  const { error: updateError } = await supabase
    .from("user_settings")
    .update({ take_home_percent: percent })
    .not("user_id", "is", null);
  if (updateError) throw updateError;
  return percent;
}

// Deleting a paycheck removes the money only if you entered it by hand.
// If it was attached to an imported bank deposit, the deposit stays (it's
// real money that hit your account) and just goes back to being income.
export async function deletePaycheck(supabase: Client, id: string) {
  const { data: paycheck, error } = await supabase.from("paychecks").select("transaction_id").eq("id", id).single();
  if (error) throw error;

  const { error: deleteError } = await supabase.from("paychecks").delete().eq("id", id);
  if (deleteError) throw deleteError;
  if (!paycheck.transaction_id) return;

  const { data: tx } = await supabase.from("transactions").select("import_id").eq("id", paycheck.transaction_id).maybeSingle();
  if (tx && !tx.import_id) await deleteTransaction(supabase, paycheck.transaction_id);
}
