import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { createAdminClient } from "./supabase/admin";
import { decryptToken, encryptToken } from "./token-crypto";
import { exchangePublicToken, getAccounts, PlaidError, removeItem, syncTransactions, type PlaidAccount } from "./plaid";
import { commitImport } from "./import/commit";
import type { ImportRow } from "./import/parse";

type Client = SupabaseClient<Database>;
// Plaid account id → your Money Coach account, and the day after which
// transactions are taken (so what you already imported isn't added twice).
type AccountMap = Record<string, { account_id: string; from: string | null }>;

// Bank account kinds → Money Coach account types. Loans and investments aren't tracked.
const SAVINGS_LIKE = new Set(["savings", "cd", "money market", "hsa"]);
function appTypeOf(a: PlaidAccount): "checking" | "savings" | "credit" | null {
  if (a.type === "credit") return "credit";
  if (a.type === "depository") return SAVINGS_LIKE.has(a.subtype ?? "") ? "savings" : "checking";
  return null;
}

// After Plaid's window: save the connection, match each bank account to one
// of yours (same last 4 digits) or create it, then sync.
export async function connectBank(supabase: Client, userId: string, publicToken: string) {
  const { access_token, item_id } = await exchangePublicToken(publicToken);
  const { accounts, item } = await getAccounts(access_token);
  const institution = item.institution_name || "Bank";

  const { data: mine, error } = await supabase.from("accounts").select("id, type, last4").order("created_at");
  if (error) throw error;

  const map: AccountMap = {};
  for (const a of accounts) {
    const type = appTypeOf(a);
    if (!type) continue;
    let accountId = mine.find((m) => m.type === type && a.mask && m.last4 === a.mask)?.id;
    if (!accountId) {
      const { data: created, error: e } = await supabase
        .from("accounts")
        .insert({
          name: `${institution} ${a.name}`.slice(0, 60),
          type,
          last4: a.mask && /^\d{4}$/.test(a.mask) ? a.mask : null,
          current_balance: a.balances.current ?? 0,
          credit_limit: type === "credit" && a.balances.limit ? a.balances.limit : null,
        })
        .select("id")
        .single();
      if (e) throw e;
      accountId = created.id;
    }
    // Start after the newest transaction you already have in that account.
    const { data: newest } = await supabase.from("transactions").select("date").eq("account_id", accountId).order("date", { ascending: false }).limit(1);
    map[a.account_id] = { account_id: accountId, from: newest?.[0]?.date ?? null };
  }

  const admin = createAdminClient();
  // Connecting the same bank again (e.g. after its login expired) replaces the old connection.
  const { data: old } = await admin.from("bank_connections").select("id").eq("user_id", userId).eq("institution_name", institution).neq("item_id", item_id);
  for (const o of old ?? []) await disconnectBank(userId, o.id);

  const { error: insertError } = await admin
    .from("bank_connections")
    .upsert({ user_id: userId, item_id, access_token: encryptToken(access_token), institution_name: institution, account_map: map }, { onConflict: "item_id" });
  if (insertError) throw insertError;

  const synced = await syncBank(supabase, userId);
  return { institution, accounts: Object.keys(map).length, ...synced };
}

export type SyncResult = { saved: number; skipped: number; errors: string[] };

// New transactions since last time go through the normal import path
// (duplicates, "you logged this", sorting), and balances are refreshed.
export async function syncBank(supabase: Client, userId: string): Promise<SyncResult> {
  const admin = createAdminClient();
  const { data: connections, error } = await admin.from("bank_connections").select("*").eq("user_id", userId);
  if (error) throw error;

  const result: SyncResult = { saved: 0, skipped: 0, errors: [] };
  for (const c of connections) {
    const map = (c.account_map ?? {}) as AccountMap;
    try {
      const token = decryptToken(c.access_token);
      const { added, cursor } = await syncTransactions(token, c.cursor);

      const byAccount = new Map<string, ImportRow[]>();
      for (const t of added) {
        const target = map[t.account_id];
        if (!target || t.pending || (target.from && t.date <= target.from)) {
          result.skipped++;
          continue;
        }
        // Plaid: positive = money out. Imports: negative = money out.
        const row = { date: t.date, description: t.name.slice(0, 300), amount: -t.amount };
        byAccount.set(target.account_id, [...(byAccount.get(target.account_id) ?? []), row]);
      }
      for (const [accountId, rows] of byAccount) {
        const r = await commitImport(supabase, { accountId, rows, includeLogged: false, kind: "bank", fileName: `Bank sync · ${c.institution_name ?? "Bank"}` });
        result.saved += r.saved;
        result.skipped += r.duplicates + r.skippedLogged;
      }

      // Balances straight from the bank.
      const { accounts } = await getAccounts(token);
      for (const a of accounts) {
        const target = map[a.account_id];
        if (!target || a.balances.current === null) continue;
        await supabase
          .from("accounts")
          .update({ current_balance: a.balances.current, ...(a.type === "credit" && a.balances.limit ? { credit_limit: a.balances.limit } : {}) })
          .eq("id", target.account_id);
      }

      await admin.from("bank_connections").update({ cursor, last_synced_at: new Date().toISOString(), last_error: null }).eq("id", c.id);
    } catch (e) {
      const message =
        e instanceof PlaidError && e.code === "ITEM_LOGIN_REQUIRED"
          ? `${c.institution_name}: the bank needs you to log in again. Tap "Reconnect".`
          : `${c.institution_name}: ${e instanceof Error ? e.message : "sync failed"}`;
      result.errors.push(message);
      await admin.from("bank_connections").update({ last_error: message }).eq("id", c.id);
    }
  }
  return result;
}

export async function disconnectBank(userId: string, connectionId: string) {
  const admin = createAdminClient();
  const { data: c } = await admin.from("bank_connections").select("access_token").eq("id", connectionId).eq("user_id", userId).single();
  if (!c) return;
  try {
    await removeItem(decryptToken(c.access_token));
  } catch (e) {
    console.error("Plaid item/remove failed (deleting locally anyway):", e);
  }
  await admin.from("bank_connections").delete().eq("id", connectionId).eq("user_id", userId);
}

// What the Bank screen shows (never the token).
export async function listConnections(userId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("bank_connections")
    .select("id, institution_name, account_map, last_synced_at, last_error")
    .eq("user_id", userId)
    .order("created_at");
  if (error) throw error;
  return data.map((c) => ({ ...c, account_map: (c.account_map ?? {}) as AccountMap }));
}
