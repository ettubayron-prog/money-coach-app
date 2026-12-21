// Applies what Plaid says changed since the last sync: removed, modified, added.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import type { PlaidTransaction } from "./plaid";
import { classify, commitImport, merchantOf } from "./import/commit";
import { redactNumbers, type ImportRow } from "./import/parse";
import { refreshRecurring } from "./ledger";

type Client = SupabaseClient<Database>;
export type AccountMap = Record<string, { account_id: string; from: string | null }>;
export type Changes = { added: PlaidTransaction[]; modified: PlaidTransaction[]; removed: { transaction_id: string }[] };

// Plaid: positive = money out. Imports: negative = money out.
const toRow = (t: PlaidTransaction) => ({ date: t.date, description: redactNumbers(t.name.slice(0, 300)), amount: -t.amount });

// `known`: ids already saved, so a change sent twice updates instead of adding.
export function planSync(changes: Changes, map: AccountMap, known: Set<string>) {
  const add = new Map<string, ImportRow[]>();
  const modify = changes.modified.filter((t) => known.has(t.transaction_id) && t.amount !== 0);
  let skipped = 0;
  for (const t of changes.added) {
    if (known.has(t.transaction_id)) {
      modify.push(t);
      continue;
    }
    const target = map[t.account_id];
    if (!target || t.pending || t.amount === 0 || (target.from && t.date <= target.from)) {
      skipped++;
      continue;
    }
    add.set(target.account_id, [...(add.get(target.account_id) ?? []), { ...toRow(t), plaid_transaction_id: t.transaction_id }]);
  }
  return { add, modify, remove: changes.removed.map((r) => r.transaction_id), skipped };
}

// Every step can safely run twice: the caller saves the cursor only after all of it.
export async function applySync(supabase: Client, changes: Changes, map: AccountMap, fileName: string) {
  const ids = [...changes.added, ...changes.modified].map((t) => t.transaction_id);
  const known = new Set<string>();
  // 50 at a time: the ids travel in the request address.
  for (let i = 0; i < ids.length; i += 50) {
    const { data, error } = await supabase.from("transactions").select("plaid_transaction_id").in("plaid_transaction_id", ids.slice(i, i + 50));
    if (error) throw error;
    data.forEach((d) => known.add(d.plaid_transaction_id!));
  }
  const plan = planSync(changes, map, known);
  const touched = new Set<string>();

  // Removals first, so a purchase the bank re-sends under a new id isn't taken for a duplicate.
  // Only synced rows have a bank id, so hand entries are never deleted.
  for (let i = 0; i < plan.remove.length; i += 50) {
    const { data, error } = await supabase.from("transactions").delete().in("plaid_transaction_id", plan.remove.slice(i, i + 50)).select("merchant");
    if (error) throw error;
    data.forEach((d) => touched.add(d.merchant));
  }

  for (const t of plan.modify) {
    const row = toRow(t);
    const type = classify(row);
    const merchant = merchantOf(type, row.description);
    const before = await supabase.from("transactions").select("merchant").eq("plaid_transaction_id", t.transaction_id).maybeSingle();
    if (before.error) throw before.error;
    // The category stays. shortcut: the duplicate fingerprint keeps the old amount,
    // so importing a file with the new one would add it again.
    const { error } = await supabase
      .from("transactions")
      .update({ date: row.date, amount: Math.abs(row.amount), type, merchant, original_description: row.description })
      .eq("plaid_transaction_id", t.transaction_id);
    if (error) throw error;
    if (before.data) touched.add(before.data.merchant);
    touched.add(merchant);
  }

  let saved = 0;
  let skipped = plan.skipped;
  for (const [accountId, rows] of plan.add) {
    const r = await commitImport(supabase, { accountId, rows, includeLogged: false, kind: "bank", fileName });
    saved += r.saved;
    skipped += r.duplicates + r.skippedLogged;
  }
  for (const m of touched) await refreshRecurring(supabase, m);
  return { saved, skipped };
}
