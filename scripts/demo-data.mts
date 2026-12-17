// Demo data so you can try every screen without your real numbers.
//
//   npm run demo:seed    → adds ~3 months of fake data
//   npm run demo:clear -- --yes → deletes ALL accounts, transactions, paychecks,
//                                 goals, payments, rules and bank connections (keeps categories,
//                                 settings and the AI usage log, which is real money)
//
// Run demo:clear before you start entering your real data.
// Uses the secret key from .env.local, so it only runs on your computer.

import { createClient } from "@supabase/supabase-js";
import type { Database } from "../lib/database.types.ts";
import { hashBatch } from "../lib/hash.ts";
import { cleanMerchant } from "../lib/merchant.ts";

const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});

// Same "random" numbers every run, so the demo always looks the same.
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const between = (min: number, max: number) => Math.round((min + rand() * (max - min)) * 100) / 100;

async function getUserId(): Promise<string> {
  const email = process.env.ALLOWED_EMAIL!.toLowerCase();
  const { data, error } = await supabase.auth.admin.listUsers();
  if (error) throw error;
  const user = data.users.find((u) => u.email?.toLowerCase() === email);
  if (!user) throw new Error(`No Supabase user for ${email}. Create it in Authentication → Users.`);
  return user.id;
}

function must<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data as T;
}

async function clear(userId: string) {
  // Order matters: children before parents.
  for (const table of [
    "paychecks", "transactions", "imports", "categorization_rules", "scheduled_payments",
    "savings_goals", "alerts_sent", "bank_connections", "accounts",
  ] as const) {
    must(await supabase.from(table).delete().eq("user_id", userId));
  }
  must(await supabase.from("user_settings").update({ take_home_percent: 82 }).eq("user_id", userId));
  console.log("Cleared. Categories, settings and the AI usage log were kept (take-home reset to 82%).");
}

// The data below is written as if today were Oct 20, 2026. Shift every date so "today" is really today
// (otherwise the Home screen would show an empty current month).
const SHIFT_DAYS = Math.round((Date.parse(new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" })) - Date.parse("2026-10-20")) / 86_400_000);
const shift = (iso: string) => new Date(Date.parse(iso) + SHIFT_DAYS * 86_400_000).toISOString().slice(0, 10);

// Keeps the fake student's spending a bit under their pay, so the Home screen looks healthy.
const SPEND_SCALE = 0.6;

async function seedDemo(userId: string) {
  const existing = must(await supabase.from("accounts").select("id").eq("user_id", userId));
  if (existing.length) throw new Error("You already have accounts. Run `npm run demo:clear -- --yes` first.");

  const categories = must(await supabase.from("categories").select("id, name").eq("user_id", userId));
  const cat = (prefix: string) => categories.find((c) => c.name.startsWith(prefix))!.id;

  // Two separate inserts, so checking is created first and always lists first.
  const { data: checking, error: checkingError } = await supabase
    .from("accounts")
    .insert({ user_id: userId, name: "Chase checking (demo)", type: "checking", current_balance: 642.18, last4: "1111" })
    .select("id, type")
    .single();
  if (checkingError) throw checkingError;
  const { data: card, error: cardError } = await supabase
    .from("accounts")
    .insert({
      user_id: userId, name: "Chase card (demo)", type: "credit", current_balance: 352.4, credit_limit: 1000,
      statement_closing_day: 25, payment_due_day: 22, last4: "2222",
      last_statement_balance: 286.4, last_statement_date: shift("2026-09-25"),
    })
    .select("id, type")
    .single();
  if (cardError) throw cardError;

  type Row = {
    accountId: string; date: string; amount: number; type: "expense" | "income" | "transfer";
    description: string; category?: string; recurring?: boolean; review?: boolean;
  };
  const rows: Row[] = [];
  const months = [
    { ym: "2026-08", days: 31 },
    { ym: "2026-09", days: 30 },
    { ym: "2026-10", days: 20 }, // up to "today" (Oct 20)
  ];
  const day = (ym: string, d: number) => `${ym}-${String(d).padStart(2, "0")}`;

  months.forEach(({ ym, days }, i) => {
    const spend = (description: string, category: string, min: number, max: number, count: number, recurring = false) => {
      for (let n = 0; n < count; n++) {
        rows.push({ accountId: card.id, date: day(ym, 1 + Math.floor(rand() * days)), amount: Math.round(between(min, max) * SPEND_SCALE * 100) / 100, type: "expense", description, category, recurring });
      }
    };
    spend("TRADER JOE S #540 NEW YORK NY", "Food", 28, 56, 4);
    spend("KEY FOOD 1123 BROOKLYN NY", "Food", 12, 30, 2);
    // Eating out creeps up each month, so October shows as "over".
    spend("CHIPOTLE 2291", "Eating", 11, 15, 3 + i * 2);
    spend("SQ *JOE'S PIZZA 4421 NEW YORK NY", "Eating", 4, 9, 2 + i);
    spend("MTA*NYCT PAYGO", "Transportation", 34, 34, Math.min(4, Math.ceil(days / 7)), true);
    rows.push({ accountId: card.id, date: day(ym, 5), amount: 5.99, type: "expense", description: "SPOTIFY USA", category: "Subscriptions", recurring: true });
    rows.push({ accountId: checking.id, date: day(ym, 1), amount: 40, type: "expense", description: "MINT MOBILE 800-683-7392", category: "Phone", recurring: true });
    if (i < 2) spend("HUNTER COLLEGE BOOKSTORE", "School", 35, 80, 1);
    spend("UNIQLO 34TH ST", "Clothing", 25, 45, 1);
    spend("AMC 34TH ST 14", "Fun", 15, 20, 1);
    // Paying last month's statement in full: a transfer on both accounts.
    if (i > 0) {
      const paid = i === 1 ? 241.75 : 286.4;
      rows.push({ accountId: checking.id, date: day(ym, 20), amount: paid, type: "transfer", description: "CHASE CREDIT CRD AUTOPAY" });
      rows.push({ accountId: card.id, date: day(ym, 20), amount: paid, type: "transfer", description: "Payment Thank You-Mobile" });
    }
  });
  // Two purchases waiting in the review inbox.
  rows.push({ accountId: card.id, date: "2026-10-18", amount: 23.5, type: "expense", description: "BKLYN LARDER LLC", review: true });
  rows.push({ accountId: card.id, date: "2026-10-19", amount: 9.75, type: "expense", description: "SQ *GREENPOINT KIOSK", review: true });

  // Paychecks every other Friday; hours vary 20–25.
  const paychecks = [
    ["2026-08-07", 22], ["2026-08-21", 25], ["2026-09-04", 20],
    ["2026-09-18", 24], ["2026-10-02", 21.5], ["2026-10-16", 23],
  ] as const;
  const paycheckRows = paychecks.map(([date, hours]) => {
    const gross = Math.round(hours * 19.25 * 100) / 100;
    const net = Math.round(gross * between(0.85, 0.87) * 100) / 100;
    rows.push({ accountId: checking.id, date, amount: net, type: "income", description: `Paycheck · ${hours} h` });
    return { date: shift(date), hours, gross, net };
  });

  rows.forEach((r) => (r.date = shift(r.date)));
  const hashed = hashBatch(rows);
  const inserted = must(
    await supabase
      .from("transactions")
      .insert(
        hashed.map((r) => ({
          user_id: userId,
          account_id: r.accountId,
          date: r.date,
          amount: r.amount,
          type: r.type,
          original_description: r.description,
          merchant: r.type === "income" ? "Paycheck" : cleanMerchant(r.description),
          category_id: r.category ? cat(r.category) : null,
          is_recurring: r.recurring ?? false,
          needs_review: r.review ?? false,
          unique_hash: r.unique_hash,
        }))
      )
      .select("id, date, type")
  );

  must(
    await supabase.from("paychecks").insert(
      paycheckRows.map((p) => ({
        user_id: userId,
        pay_date: p.date,
        hours_worked: p.hours,
        gross_amount: p.gross,
        net_amount: p.net,
        net_is_estimated: false,
        account_id: checking.id,
        transaction_id: inserted.find((t) => t.type === "income" && t.date === p.date)?.id ?? null,
      }))
    )
  );

  must(
    await supabase.from("savings_goals").insert([
      { user_id: userId, name: "Emergency fund", target_amount: 1000, current_amount: 220, target_date: shift("2027-05-31") },
      { user_id: userId, name: "New laptop", target_amount: 900, current_amount: 150, target_date: shift("2027-01-15") },
    ])
  );
  must(
    await supabase.from("scheduled_payments").insert([
      { user_id: userId, name: "Mint Mobile", amount: 40, frequency: "monthly", next_due_date: shift("2026-11-01"), account_id: checking.id },
      { user_id: userId, name: "Spotify", amount: 5.99, frequency: "monthly", next_due_date: shift("2026-11-05"), account_id: card.id },
      { user_id: userId, name: "Spring tuition fee", amount: 175, frequency: "once", next_due_date: shift("2026-11-15"), account_id: checking.id },
    ])
  );

  console.log(`Demo data added: 2 accounts, ${inserted.length} transactions, ${paycheckRows.length} paychecks, 2 goals, 3 scheduled payments.`);
}

const command = process.argv[2];
const userId = await getUserId();
if (command === "seed") {
  await seedDemo(userId);
} else if (command === "clear") {
  if (!process.argv.includes("--yes")) {
    console.log("This deletes ALL your accounts and transactions. Run again with: npm run demo:clear -- --yes");
  } else {
    await clear(userId);
  }
} else {
  console.log("Usage: npm run demo:seed  |  npm run demo:clear -- --yes");
}
