// Proves Row Level Security: user B cannot read, change, delete or forge user A's rows.
// Runs only against a LOCAL Supabase (`npx supabase start`), never a hosted project:
//   RLS_TEST_URL=http://127.0.0.1:54321 RLS_TEST_ANON_KEY=... RLS_TEST_SERVICE_KEY=... npm test
// Without those variables the suite is skipped.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../lib/database.types.ts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.RLS_TEST_URL;
const anonKey = process.env.RLS_TEST_ANON_KEY;
const serviceKey = process.env.RLS_TEST_SERVICE_KEY;
const isLocal = !!url && /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url);
if (url && !isLocal) throw new Error("RLS tests refuse to run against a non-local Supabase URL.");

const opts = { auth: { persistSession: false, autoRefreshToken: false } };

describe.skipIf(!isLocal || !anonKey || !serviceKey)("Row Level Security", () => {
  let admin: SupabaseClient<Database>;
  const password = "test-password-" + Math.random().toString(36).slice(2);
  const run = Date.now();
  const emails = { a: `rls-a-${run}@example.test`, b: `rls-b-${run}@example.test` };
  const ids = { a: "", b: "" };
  let a: SupabaseClient<Database>;
  let b: SupabaseClient<Database>;
  let accountId = "";

  beforeAll(async () => {
    admin = createClient<Database>(url!, serviceKey!, opts);
    for (const k of ["a", "b"] as const) {
      const { data, error } = await admin.auth.admin.createUser({ email: emails[k], password, email_confirm: true });
      if (error) throw error;
      ids[k] = data.user.id;
    }
    const signIn = async (email: string) => {
      const c = createClient<Database>(url!, anonKey!, opts);
      const { error } = await c.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return c;
    };
    a = await signIn(emails.a);
    b = await signIn(emails.b);
    const { data, error } = await a.from("accounts").insert({ name: "A checking", type: "checking", current_balance: 500 }).select("id").single();
    if (error) throw error;
    accountId = data.id;
  });

  afterAll(async () => {
    for (const id of Object.values(ids)) if (id) await admin.auth.admin.deleteUser(id);
  });

  it("lets A read their own row", async () => {
    const { data } = await a.from("accounts").select("id").eq("id", accountId);
    expect(data).toHaveLength(1);
  });

  it("hides A's row from B", async () => {
    const { data, error } = await b.from("accounts").select("id").eq("id", accountId);
    expect(error).toBeNull();
    expect(data).toHaveLength(0);
  });

  it("does not let B update or delete A's row", async () => {
    await b.from("accounts").update({ current_balance: 0 }).eq("id", accountId);
    await b.from("accounts").delete().eq("id", accountId);
    const { data } = await admin.from("accounts").select("current_balance").eq("id", accountId).single();
    expect(Number(data?.current_balance)).toBe(500);
  });

  it("does not let B insert a row as A", async () => {
    const { error } = await b.from("accounts").insert({ user_id: ids.a, name: "forged", type: "cash" });
    expect(error).not.toBeNull();
  });

  it("gives the signed-out visitor nothing", async () => {
    const anon = createClient<Database>(url!, anonKey!, opts);
    const { data, error } = await anon.from("accounts").select("id");
    expect(error !== null || data?.length === 0).toBe(true);
  });

  it("keeps bank_connections closed to signed-in users", async () => {
    const { data, error } = await a.from("bank_connections").select("*");
    expect(error !== null || data?.length === 0).toBe(true);
  });

  it("splits only add up, stay private, and drop when the amount changes", async () => {
    const cats = (await a.from("categories").select("id").limit(2)).data!;
    const tx = (await a.from("transactions").insert({ account_id: accountId, date: "2026-12-01", original_description: "SPLIT SHOP", merchant: "Split Shop", amount: 20, type: "expense", unique_hash: `split-${run}` }).select("id").single()).data!.id;
    const parts = (x: number, y: number) => [{ category_id: cats[0].id, amount: x }, { category_id: cats[1].id, amount: y }];
    const count = async () => (await admin.from("transaction_splits").select("id").eq("transaction_id", tx)).data!.length;

    expect((await a.rpc("set_splits", { p_transaction_id: tx, p_splits: parts(12, 7) })).error?.message).toContain("add up");
    expect(await count()).toBe(0);
    expect((await a.rpc("set_splits", { p_transaction_id: tx, p_splits: parts(12, 8) })).error).toBeNull();
    expect(await count()).toBe(2);

    expect((await b.rpc("set_splits", { p_transaction_id: tx, p_splits: [] })).error).not.toBeNull();
    expect((await b.from("transaction_splits").insert({ transaction_id: tx, amount: 1 })).error).not.toBeNull();
    expect((await b.from("transaction_splits").select("id")).data).toHaveLength(0);
    expect(await count()).toBe(2);

    await a.from("transactions").update({ amount: 25 }).eq("id", tx);
    expect(await count()).toBe(0);
  });

  it("keeps each user's dismissed offers private", async () => {
    expect((await a.from("dismissed_offers").insert({ offer_id: "spotify-student" })).error).toBeNull();
    expect((await a.from("dismissed_offers").insert({ offer_id: "spotify-student" })).error?.code).toBe("23505");
    expect((await b.from("dismissed_offers").select("offer_id")).data).toHaveLength(0);
    expect((await b.from("dismissed_offers").insert({ user_id: ids.a, offer_id: "deezer-student" })).error).not.toBeNull();
    await b.from("dismissed_offers").delete().eq("offer_id", "spotify-student");
    expect((await a.from("dismissed_offers").select("offer_id")).data).toHaveLength(1);
  });
});
