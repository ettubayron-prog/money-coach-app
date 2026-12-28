// The deposit search against a LOCAL database (see rls.test.ts for how to run it).
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../lib/database.types.ts";
import { afterAll, describe, expect, it } from "vitest";
import { loadPayHistory } from "../lib/load-pay-history";

const url = process.env.RLS_TEST_URL;
const anonKey = process.env.RLS_TEST_ANON_KEY;
const serviceKey = process.env.RLS_TEST_SERVICE_KEY;
const isLocal = !!url && /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url);
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

describe.skipIf(!isLocal || !anonKey || !serviceKey)("pay deposits in the database", () => {
  let userId = "";
  const admin = () => createClient<Database>(url!, serviceKey!, opts);
  afterAll(async () => void (userId && (await admin().auth.admin.deleteUser(userId))));

  it("finds payroll and DailyPay payday deposits, not advances", async () => {
    const email = `pay-${Date.now()}@example.test`;
    const password = "test-password-" + Math.random().toString(36).slice(2);
    userId = (await admin().auth.admin.createUser({ email, password, email_confirm: true })).data.user!.id;
    const db = createClient<Database>(url!, anonKey!, opts);
    await db.auth.signInWithPassword({ email, password });
    const account = (await db.from("accounts").insert({ name: "Bank", type: "checking" }).select("id").single()).data!.id;
    const row = (date: string, merchant: string, original_description: string) => ({
      account_id: account, date, merchant, original_description, amount: 50, type: "income", unique_hash: date,
    });
    const { error } = await db.from("transactions").insert([
      row("2027-01-07", "Target", "DAILYPAY TARGET 0000"), // saved before it was called Paycheck
      row("2027-01-06", "Paycheck", "DAILYPAY DAILY PAYM 0000"),
      row("2027-01-05", "Paycheck", "DAILYPAY CARD 0000"),
      row("2027-01-04", "Paycheck", "ACME PAYROLL"),
      row("2027-01-03", "Target", "TARGET REFUND"),
    ]);
    expect(error).toBeNull();
    expect((await loadPayHistory(db)).map((p) => p.pay_date)).toEqual(["2027-01-07", "2027-01-04"]);
  });
});
