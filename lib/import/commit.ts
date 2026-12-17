import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import type { AccountType } from "../types";
import { redactNumbers, type ImportRow } from "./parse";
import { hashBatch } from "../hash";
import { cleanMerchant } from "../merchant";
import { addDays } from "../dates";
import { refreshRecurring } from "../ledger";
import { sortTransactions } from "../categorize";
import { replaceEstimatedNet } from "../paychecks";
import { daysBetween, isSamePaycheck, PAYROLL_DEPOSIT } from "../paycheck-math";

type Client = SupabaseClient<Database>;
type TxType = "expense" | "income" | "transfer";

export type PreviewRow = ImportRow & {
  type: TxType;
  merchant: string;
  unique_hash: string;
  // new: will be saved · duplicate: already imported before ·
  // logged: looks like something you already entered by hand
  status: "new" | "duplicate" | "logged";
  // Set when this deposit is a paycheck you already logged by hand.
  paycheck?: { transactionId: string; estimated: boolean };
};

// Money moving between your own accounts isn't spending or income.
// Kept narrow on purpose: a bill like "VERIZON AUTOPAY" is real spending.
const OUTGOING_TRANSFER = /(CHASE CREDIT CRD|PAYMENT TO CHASE CARD|ONLINE TRANSFER TO|TRANSFER TO (SAV|CHK))/i;
const INCOMING_TRANSFER = /(PAYMENT THANK YOU|AUTOMATIC PAYMENT - THANK|ONLINE TRANSFER FROM|TRANSFER FROM (SAV|CHK))/i;

export function classify(row: ImportRow): TxType {
  if (row.amount < 0) return OUTGOING_TRANSFER.test(row.description) ? "transfer" : "expense";
  return INCOMING_TRANSFER.test(row.description) ? "transfer" : "income";
}

// Works out what each row is and whether it's already in the database.
// Always run on the server, so the browser can't skip duplicate checks.
export async function previewImport(supabase: Client, accountId: string, input: ImportRow[]): Promise<PreviewRow[]> {
  if (input.length === 0) return [];
  // Security rule: long card/account numbers are cut to their last 4 digits
  // before anything is hashed or saved, whatever kind of file they came from.
  const rows = input.map((r) => ({ ...r, description: redactNumbers(r.description) }));
  const hashed = hashBatch(
    rows.map((r) => ({ ...r, accountId, type: classify(r), amount: Math.abs(r.amount) }))
  );

  // 1. Exact duplicates: same fingerprint already saved (re-uploaded file).
  const existing = new Set<string>();
  // 50 at a time: the hashes travel in the request address, which has a size limit.
  for (let i = 0; i < hashed.length; i += 50) {
    const { data, error } = await supabase
      .from("transactions")
      .select("unique_hash")
      .in("unique_hash", hashed.slice(i, i + 50).map((h) => h.unique_hash));
    if (error) throw error;
    data.forEach((d) => existing.add(d.unique_hash));
  }

  // 2. Hand-entered matches: same account, type and amount within 3 days.
  const dates = rows.map((r) => r.date).sort();
  const { data: manual, error } = await supabase
    .from("transactions")
    .select("id, date, amount, type, merchant")
    .eq("account_id", accountId)
    .is("import_id", null)
    .gte("date", addDays(dates[0], -3))
    .lte("date", addDays(dates[dates.length - 1], 3));
  if (error) throw error;
  const unmatched = [...manual];

  // 3. Paychecks you logged by hand: which ones still have an estimated net.
  const loggedPaychecks = manual.filter((m) => m.type === "income" && m.merchant === "Paycheck").map((m) => m.id);
  const estimated = new Set<string>();
  if (loggedPaychecks.length) {
    const { data: pcs, error: pcError } = await supabase
      .from("paychecks")
      .select("transaction_id")
      .eq("net_is_estimated", true)
      .in("transaction_id", loggedPaychecks);
    if (pcError) throw pcError;
    pcs.forEach((p) => p.transaction_id && estimated.add(p.transaction_id));
  }

  return hashed.map((h) => {
    const merchant = h.type === "income" && PAYROLL_DEPOSIT.test(h.description) ? "Paycheck" : cleanMerchant(h.description);
    const base = { date: h.date, description: h.description, amount: h.amount, type: h.type, unique_hash: h.unique_hash, merchant };
    if (existing.has(h.unique_hash)) return { ...base, status: "duplicate" as const };

    // Exact match first: same type and amount within 3 days.
    let match = unmatched.findIndex((m) => m.type === h.type && m.amount === h.amount && daysBetween(m.date, h.date) <= 3);
    // Then a paycheck you logged: its amount can differ (an estimate vs. the real deposit).
    if (match === -1 && h.type === "income") {
      match = unmatched.findIndex((m) => m.type === "income" && m.merchant === "Paycheck" && isSamePaycheck(m, h));
    }
    if (match === -1) return { ...base, status: "new" as const };

    const [m] = unmatched.splice(match, 1); // each manual entry matches only one row
    const paycheck = m.merchant === "Paycheck" ? { transactionId: m.id, estimated: estimated.has(m.id) } : undefined;
    return { ...base, status: "logged" as const, paycheck };
  });
}

// Saves the rows marked "new" (and "logged" ones if you chose to keep them).
export async function commitImport(
  supabase: Client,
  input: {
    accountId: string;
    rows: ImportRow[];
    includeLogged: boolean;
    importId?: string; // PDF imports already have one
    kind: "csv" | "excel" | "pdf" | "bank";
    fileName: string;
  }
) {
  const { data: account, error: accountError } = await supabase.from("accounts").select("type").eq("id", input.accountId).single();
  if (accountError) throw accountError;

  const preview = await previewImport(supabase, input.accountId, input.rows);
  const toSave = preview.filter((r) => r.status === "new" || (input.includeLogged && r.status === "logged"));

  let importId = input.importId;
  if (!importId) {
    const { data, error } = await supabase
      .from("imports")
      .insert({ account_id: input.accountId, kind: input.kind, file_name: input.fileName, status: "preview" })
      .select("id")
      .single();
    if (error) throw error;
    importId = data.id;
  }

  if (toSave.length) {
    const { error } = await supabase.from("transactions").upsert(
      toSave.map((r) => ({
        account_id: input.accountId,
        date: r.date,
        amount: r.amount,
        type: r.type,
        original_description: r.description,
        merchant: r.merchant,
        // Expenses start "waiting"; sortTransactions below sorts them right away.
        needs_review: r.type === "expense",
        unique_hash: r.unique_hash,
        import_id: importId,
      })),
      { onConflict: "user_id,unique_hash", ignoreDuplicates: true }
    );
    if (error) throw error;
  }

  const { error: statusError } = await supabase
    .from("imports")
    .update({ status: "saved", transactions_detected: preview.length, account_id: input.accountId })
    .eq("id", importId);
  if (statusError) throw statusError;

  // A skipped deposit that matched an *estimated* paycheck: the bank amount
  // is your real take-home, so it replaces the estimate.
  const paychecksUpdated: { payDate: string; net: number }[] = [];
  if (!input.includeLogged) {
    for (const r of preview) {
      if (r.status !== "logged" || !r.paycheck?.estimated) continue;
      const updated = await replaceEstimatedNet(supabase, r.paycheck.transactionId, r.amount);
      if (updated) paychecksUpdated.push(updated);
    }
  }

  // Sort the new spending: your rules first, then Claude.
  const sorted = await sortTransactions(supabase, { importId });

  // Recurring detection for every merchant that got new spending.
  const merchants = new Set(toSave.filter((r) => r.type === "expense").map((r) => r.merchant));
  for (const m of merchants) await refreshRecurring(supabase, m);

  return {
    importId,
    saved: toSave.length,
    duplicates: preview.filter((r) => r.status === "duplicate").length,
    skippedLogged: input.includeLogged ? 0 : preview.filter((r) => r.status === "logged").length,
    paychecksUpdated,
    sorted,
    accountType: account.type as AccountType,
  };
}
