// The same changes against a LOCAL database (see rls.test.ts for how to run it).
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../lib/database.types.ts";
import { afterAll, describe, expect, it } from "vitest";
import { applySync, syncStart } from "../lib/plaid-sync";
import { commitImport } from "../lib/import/commit";

const url = process.env.RLS_TEST_URL;
const anonKey = process.env.RLS_TEST_ANON_KEY;
const serviceKey = process.env.RLS_TEST_SERVICE_KEY;
const isLocal = !!url && /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url);
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

describe.skipIf(!isLocal || !anonKey || !serviceKey)("bank sync against the database", () => {
  const userIds: string[] = [];
  const admin = () => createClient<Database>(url!, serviceKey!, opts);
  afterAll(async () => void (await Promise.all(userIds.map((id) => admin().auth.admin.deleteUser(id)))));

  async function signedIn() {
    const email = `sync-${Date.now()}-${userIds.length}@example.test`;
    const password = "test-password-" + Math.random().toString(36).slice(2);
    const created = await admin().auth.admin.createUser({ email, password, email_confirm: true });
    userIds.push(created.data.user!.id);
    const db = createClient<Database>(url!, anonKey!, opts);
    await db.auth.signInWithPassword({ email, password });
    return db;
  }

  it("adds, changes and removes, without touching a hand entry", async () => {
    const db = await signedIn();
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

  it("loses nothing and doubles nothing when the bank is connected again", async () => {
    const db = await signedIn();
    const account = (await db.from("accounts").insert({ name: "Reconnect", type: "credit" }).select("id").single()).data!.id;
    const tx = (transaction_id: string, date: string, amount: number, name: string) => ({ transaction_id, date, amount, account_id: "bank", name, merchant_name: null, pending: false });
    const saved = async () =>
      (await db.from("transactions").select("date, amount, merchant").eq("account_id", account).order("date").order("amount")).data!.map((r) => `${r.date} ${r.amount}`);
    const connect = async (added: ReturnType<typeof tx>[]) =>
      applySync(db, { added, modified: [], removed: [] }, { bank: { account_id: account, from: await syncStart(db, account) } }, "test");

    // Two identical coffees on the same day, and a later purchase.
    const history = [tx("a", "2027-02-10", 5, "CORNER CAFE"), tx("b", "2027-02-10", 5, "CORNER CAFE"), tx("c", "2027-02-12", 20, "BOOK SHOP")];
    await connect(history);
    expect(await saved()).toEqual(["2027-02-10 5", "2027-02-10 5", "2027-02-12 20"]);

    // Reconnecting gives every purchase a new id. One posted late, 7 days back, and one on the newest day.
    const again = [...history.map((t) => ({ ...t, transaction_id: `new-${t.transaction_id}` })), tx("late", "2027-02-05", 8, "PHARMACY"), tx("same-day", "2027-02-12", 3, "NEWSSTAND")];
    // Logged by hand while the bank was disconnected: it must not move the start date, or count twice.
    await db.from("transactions").insert({ account_id: account, date: "2027-02-25", original_description: "Hand", merchant: "Hand", amount: 9, type: "expense", unique_hash: "hand-9" });
    await connect([...again, tx("h", "2027-02-25", 9, "HARDWARE")]);
    const expected = ["2027-02-05 8", "2027-02-10 5", "2027-02-10 5", "2027-02-12 3", "2027-02-12 20", "2027-02-25 9"];
    expect(await saved()).toEqual(expected);
    await connect(again.map((t) => ({ ...t, transaction_id: `third-${t.transaction_id}` }))); // and a third time
    expect(await saved()).toEqual(expected);
  });

  it("does not look back into days imported from a file", async () => {
    const db = await signedIn();
    const account = (await db.from("accounts").insert({ name: "File", type: "credit" }).select("id").single()).data!.id;
    const map = { bank: { account_id: account, from: null } };
    await applySync(db, { added: [{ transaction_id: `f-${account}`, date: "2027-03-01", amount: 4, account_id: "bank", name: "DELI", merchant_name: null, pending: false }], modified: [], removed: [] }, map, "test");
    expect(await syncStart(db, account)).toBe("2027-02-21");
    await commitImport(db, { accountId: account, rows: [{ date: "2027-02-27", description: "STATEMENT LINE", amount: -6 }], includeLogged: false, kind: "csv", fileName: "test.csv" });
    expect(await syncStart(db, account)).toBe("2027-02-27");
  });
});
