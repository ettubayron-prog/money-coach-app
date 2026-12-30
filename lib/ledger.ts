import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import type { AccountType } from "./types";
import { hashBase, uniqueHash, type HashInput } from "./hash";
import { cleanMerchant } from "./merchant";
import { addDays, todayNY } from "./dates";
import { round2 } from "./paycheck-math";

type Client = SupabaseClient<Database>;
type TxType = "expense" | "income" | "transfer";

// How a transaction moves an account's balance.
// Checking/savings/cash track money you HAVE; credit tracks money you OWE.
export function balanceDelta(accountType: AccountType, txType: TxType, amount: number): number {
  if (accountType === "credit") return txType === "expense" ? amount : -amount;
  return txType === "income" ? amount : -amount;
}

async function adjustBalance(supabase: Client, accountId: string, txType: TxType, amount: number, direction: 1 | -1) {
  const { data: account, error } = await supabase
    .from("accounts")
    .select("type, current_balance")
    .eq("id", accountId)
    .single();
  if (error) throw error;

  const delta = balanceDelta(account.type as AccountType, txType, amount) * direction;
  const { error: updateError } = await supabase
    .from("accounts")
    .update({ current_balance: round2(account.current_balance + delta) })
    .eq("id", accountId);
  if (updateError) throw updateError;
}

// A manual entry is always kept, even if it matches an earlier one exactly
// (two $3 coffees in one day), so it takes the next unused occurrence number.
async function nextManualHash(supabase: Client, input: HashInput): Promise<string> {
  const base = hashBase(input);
  const candidates = Array.from({ length: 30 }, (_, i) => uniqueHash(base, i + 1));
  const { data, error } = await supabase.from("transactions").select("unique_hash").in("unique_hash", candidates);
  if (error) throw error;
  const taken = new Set(data.map((r) => r.unique_hash));
  const free = candidates.find((h) => !taken.has(h));
  if (!free) throw new Error("Too many identical entries for this day.");
  return free;
}

export type NewTransaction = {
  accountId: string;
  date: string;
  amount: number;
  type: TxType;
  description: string;
  merchant?: string;
  categoryId?: string | null;
  needsReview?: boolean;
};

// Saves one manual transaction (Add screen, paychecks) and updates the
// account balance. Imported transactions skip the balance update, because
// your balance already includes them.
export async function addManualTransaction(supabase: Client, input: NewTransaction) {
  const merchant = input.merchant ?? cleanMerchant(input.description);
  const unique_hash = await nextManualHash(supabase, input);

  const { data, error } = await supabase
    .from("transactions")
    .insert({
      account_id: input.accountId,
      date: input.date,
      amount: round2(input.amount),
      type: input.type,
      original_description: input.description,
      merchant,
      category_id: input.categoryId ?? null,
      needs_review: input.needsReview ?? false,
      unique_hash,
    })
    .select()
    .single();
  if (error) throw error;

  await adjustBalance(supabase, input.accountId, input.type, input.amount, 1);
  if (input.type === "expense") await refreshRecurring(supabase, merchant);
  return data;
}

// Changes the amount of a saved transaction. If it was entered by hand, the
// account balance moves by the difference (imports never touched balances).
export async function updateTransactionAmount(supabase: Client, id: string, newAmount: number) {
  const { data: tx, error } = await supabase
    .from("transactions")
    .select("account_id, amount, type, import_id")
    .eq("id", id)
    .single();
  if (error) throw error;

  const amount = round2(newAmount);
  const { error: updateError } = await supabase.from("transactions").update({ amount }).eq("id", id);
  if (updateError) throw updateError;
  if (!tx.import_id) await adjustBalance(supabase, tx.account_id, tx.type as TxType, round2(amount - tx.amount), 1);
}

export async function editTransaction(supabase: Client, id: string, edit: { merchant: string; amount: number }) {
  const { data: old, error } = await supabase.from("transactions").select("amount, type").eq("id", id).single();
  if (error) throw error;
  const { error: nameError } = await supabase.from("transactions").update({ merchant: edit.merchant }).eq("id", id);
  if (nameError) throw nameError;
  if (round2(edit.amount) !== old.amount) await updateTransactionAmount(supabase, id, edit.amount);
  if (old.type === "expense") await refreshRecurring(supabase, edit.merchant);
}

export async function deleteTransaction(supabase: Client, id: string) {
  const { data: tx, error } = await supabase
    .from("transactions")
    .select("account_id, amount, type, import_id")
    .eq("id", id)
    .single();
  if (error) throw error;

  const { error: deleteError } = await supabase.from("transactions").delete().eq("id", id);
  if (deleteError) throw deleteError;
  // Only manual entries changed the balance, so only they are reversed.
  if (!tx.import_id) await adjustBalance(supabase, tx.account_id, tx.type as TxType, tx.amount, -1);
}

// A charge is "recurring" (a bill or subscription) when the same merchant
// shows up in at least 2 different months (within the last ~4) with a
// similar amount (±15%), about once a month, not several times a month.
// A place you just visit often (Chipotle 5× a month) is not recurring.
export async function refreshRecurring(supabase: Client, merchant: string) {
  const since = addDays(todayNY(), -125);
  const { data, error } = await supabase
    .from("transactions")
    .select("id, date, amount")
    .eq("merchant", merchant)
    .eq("type", "expense")
    .gte("date", since);
  if (error) throw error;
  if (data.length < 2) return;

  const amounts = data.map((t) => t.amount).sort((a, b) => a - b);
  const median = amounts[Math.floor(amounts.length / 2)];
  const tolerance = Math.max(1, median * 0.15);
  const similar = data.filter((t) => Math.abs(t.amount - median) <= tolerance);
  const months = new Set(similar.map((t) => t.date.slice(0, 7)));
  const perMonth = similar.length / months.size;
  const recurring = months.size >= 2 && perMonth <= 1.5;

  const { error: updateError } = await supabase
    .from("transactions")
    .update({ is_recurring: recurring })
    .in("id", (recurring ? similar : data).map((t) => t.id));
  if (updateError) throw updateError;
}
