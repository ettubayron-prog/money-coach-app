// The same changes against a LOCAL database (see rls.test.ts for how to run it).
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../lib/database.types.ts";
import { afterAll, describe, expect, it } from "vitest";
import { applySync } from "../lib/plaid-sync";

const url = process.env.RLS_TEST_URL;
const anonKey = process.env.RLS_TEST_ANON_KEY;
const serviceKey = process.env.RLS_TEST_SERVICE_KEY;
const isLocal = !!url && /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url);
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

describe.skipIf(!isLocal || !anonKey || !serviceKey)("bank sync against the database", () => {
  let userId = "";
  const admin = () => createClient<Database>(url!, serviceKey!, opts);
  afterAll(async () => void (userId && (await admin().auth.admin.deleteUser(userId))));

  it("adds, changes and removes, without touching a hand entry", async () => {
    const email = `sync-${Date.now()}@example.test`;
    const password = "test-password-" + Math.random().toString(36).slice(2);
    const created = await admin().auth.admin.createUser({ email, password, email_confirm: true });
    userId = created.data.user!.id;
    const db = createClient<Database>(url!, anonKey!, opts);
    await db.auth.signInWithPassword({ email, password });
    const account = (await db.from("accounts").insert({ name: "Card", type: "credit" }).select("id").single()).data!.id;
    await db.from("transactions").insert({ account_id: account, date: "2026-12-01", original_description: "Hand", merchant: "Hand", amount: 3, type: "expense", unique_hash: "hand" });

    const map = { bank: { account_id: account, from: null } };
    const tx = (transaction_id: string, amount: number) => ({ transaction_id, amount, date: "2026-12-02", account_id: "bank", name: `CAFE ${transaction_id.toUpperCase()}`, merchant_name: null, pending: false });
    const rows = async () => (await db.from("transactions").select("amount, category_id, plaid_transaction_id").order("amount")).data!;

    const first = { added: [tx("a", 20), tx("b", 7)], modified: [], removed: [] };
    await applySync(db, first, map, "test");
    await applySync(db, first, map, "test"); // the cursor wasn't saved, so it comes again
    expect((await rows()).map((r) => r.amount)).toEqual([3, 7, 20]);

    const category = (await db.from("categories").select("id").limit(1)).data![0].id;
    await db.from("transactions").update({ category_id: category }).eq("plaid_transaction_id", "a");
    await applySync(db, { added: [], modified: [tx("a", 24)], removed: [{ transaction_id: "b" }] }, map, "test");
    expect(await rows()).toEqual([
      { amount: 3, category_id: null, plaid_transaction_id: null },
      { amount: 24, category_id: category, plaid_transaction_id: "a" },
    ]);
  });
});
