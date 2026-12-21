// Against a LOCAL database (see rls.test.ts for how to run it).
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../lib/database.types.ts";
import { afterAll, describe, expect, it } from "vitest";

const url = process.env.RLS_TEST_URL;
const anonKey = process.env.RLS_TEST_ANON_KEY;
const serviceKey = process.env.RLS_TEST_SERVICE_KEY;
const isLocal = !!url && /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url);
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

describe.skipIf(!isLocal || !anonKey || !serviceKey)("commit_import", () => {
  let userId = "";
  const admin = () => createClient<Database>(url!, serviceKey!, opts);
  afterAll(async () => void (userId && (await admin().auth.admin.deleteUser(userId))));

  it("saves everything, or nothing when one row is bad", async () => {
    const email = `import-${Date.now()}@example.test`;
    const password = "test-password-" + Math.random().toString(36).slice(2);
    userId = (await admin().auth.admin.createUser({ email, password, email_confirm: true })).data.user!.id;
    const db = createClient<Database>(url!, anonKey!, opts);
    await db.auth.signInWithPassword({ email, password });
    const account = (await db.from("accounts").insert({ name: "Card", type: "credit" }).select("id").single()).data!.id;

    const row = (unique_hash: string, amount: number) => ({ date: "2026-12-01", amount, type: "expense", original_description: "CAFE", merchant: "Cafe", needs_review: true, unique_hash });
    const save = (rows: ReturnType<typeof row>[]) =>
      db.rpc("commit_import", { p_import: { account_id: account, kind: "csv", file_name: "x.csv", detected: rows.length }, p_rows: rows });
    const count = async (table: "transactions" | "imports") => (await db.from(table).select("id")).data!.length;

    expect((await save([row("ok", 5), row("bad", -1)])).error).not.toBeNull();
    expect([await count("transactions"), await count("imports")]).toEqual([0, 0]);

    expect((await save([row("ok", 5)])).error).toBeNull();
    expect((await save([row("ok", 5), row("new", 6)])).error).toBeNull(); // the repeated row is skipped
    expect([await count("transactions"), await count("imports")]).toEqual([2, 2]);
  });
});
