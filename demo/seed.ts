// The sample data: used by `npm run demo:seed` and by the public demo.
// Dates are built around `today`: three full months plus this month so far.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../lib/database.types.ts";
import { hashBatch } from "../lib/hash.ts";
import { cleanMerchant } from "../lib/merchant.ts";

const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

// One month of a part-time student's spending: $60 eating out, $20 groceries, $80 everything else.
// [day, description, category, amount]
const MONTH: [number, string, string, number][] = [
  [1, "MINT MOBILE 800-683-7392", "Phone", 15],
  [2, "CHIPOTLE 2291", "Eating", 13.25],
  [3, "MTA*NYCT PAYGO", "Transportation", 14.5],
  [5, "SPOTIFY USA", "Subscriptions", 12.99],
  [6, "TRADER JOE S #540 NEW YORK NY", "Food", 12.4],
  [8, "SQ *JOE'S PIZZA 4421 NEW YORK NY", "Eating", 6.5],
  [11, "UNIQLO 34TH ST", "Clothing", 14.9],
  [13, "HALAL GUYS 53RD ST", "Eating", 11],
  [15, "MTA*NYCT PAYGO", "Transportation", 14.5],
  [17, "CHIPOTLE 2291", "Eating", 12.75],
  [20, "KEY FOOD 1123 BROOKLYN NY", "Food", 7.6],
  [22, "AMC 34TH ST 14", "Fun", 15.11],
  [23, "CHIPOTLE 2291", "Eating", 11],
  [27, "SQ *JOE'S PIZZA 4421 NEW YORK NY", "Eating", 5.5],
];

// Amounts move between two purchases of the same category (by day), so a month's totals
// stay put and ordinary shopping isn't mistaken for a subscription.
const VARY: Record<number, number[]> = {
  6: [0, 1.5, -1.2, 2.6], 20: [0, -1.5, 1.2, -2.6], // groceries
  13: [0, 2, -2, 4], 2: [0, -2, 2, -4], // eating out
  11: [0, 5, -3, 9], 22: [0, -5, 3, -9], // clothing and fun
};

function must<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data as T;
}

export async function seedDemo(supabase: SupabaseClient<Database>, userId: string, TODAY: string) {
  // Day `day` of the month `offset` months from this one.
  const dayOf = (offset: number, day: number) =>
    new Date(Date.UTC(Number(TODAY.slice(0, 4)), Number(TODAY.slice(5, 7)) - 1 + offset, day)).toISOString().slice(0, 10);
  const nextDayOf = (day: number) => (dayOf(0, day) > TODAY ? dayOf(0, day) : dayOf(1, day));
  // Same "random" numbers every run, so the demo always looks the same.
  let seed = 42;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const between = (min: number, max: number) => Math.round((min + rand() * (max - min)) * 100) / 100;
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
  // The most recent 25th before today.
  const lastStatement = dayOf(0, 25) < TODAY ? dayOf(0, 25) : dayOf(-1, 25);
  const { data: card, error: cardError } = await supabase
    .from("accounts")
    .insert({
      user_id: userId, name: "Chase card (demo)", type: "credit", current_balance: 86.4, credit_limit: 1000,
      statement_closing_day: 25, payment_due_day: 22, last4: "2222",
      last_statement_balance: 145, last_statement_date: lastStatement,
    })
    .select("id, type")
    .single();
  if (cardError) throw cardError;

  type Row = {
    accountId: string; date: string; amount: number; type: "expense" | "income" | "transfer";
    description: string; category?: string; recurring?: boolean; review?: boolean;
  };
  const rows: Row[] = [];
  for (const offset of [-3, -2, -1, 0]) {
    for (const [day, description, category, amount] of MONTH) {
      const date = dayOf(offset, day);
      if (date > TODAY) continue;
      const phone = category === "Phone";
      const recurring = phone || category === "Subscriptions";
      const varied = Math.round((amount + (VARY[day]?.[offset + 3] ?? 0)) * 100) / 100;
      rows.push({ accountId: phone ? checking.id : card.id, date, amount: varied, type: "expense", description, category, recurring });
    }
  }
  // Every statement is paid in full a few days after it closes: a transfer on both accounts.
  for (const offset of [-3, -2, -1, 0]) {
    const closed = dayOf(offset, 25);
    if (closed > lastStatement) continue;
    const date = addDays(closed, 3) > TODAY ? TODAY : addDays(closed, 3);
    rows.push({ accountId: checking.id, date, amount: 145, type: "transfer", description: "CHASE CREDIT CRD AUTOPAY" });
    rows.push({ accountId: card.id, date, amount: 145, type: "transfer", description: "Payment Thank You-Mobile" });
  }
  // Two purchases waiting in the review inbox.
  rows.push({ accountId: card.id, date: addDays(TODAY, -2), amount: 8.5, type: "expense", description: "BKLYN LARDER LLC", review: true });
  rows.push({ accountId: card.id, date: addDays(TODAY, -1), amount: 4.75, type: "expense", description: "SQ *GREENPOINT KIOSK", review: true });

  // Paychecks every other Friday; hours vary 20–25.
  // The last one was the latest Friday before today.
  const lastFriday = addDays(TODAY, -(((new Date(TODAY).getUTCDay() + 1) % 7) + 1));
  const paychecks = [22, 25, 20, 24, 21.5, 23].map((hours, i) => [addDays(lastFriday, -70 + i * 14), hours] as const);
  const paycheckRows = paychecks.map(([written, hours]) => {
    const gross = Math.round(hours * 19.25 * 100) / 100;
    const net = Math.round(gross * between(0.85, 0.87) * 100) / 100;
    rows.push({ accountId: checking.id, date: written, amount: net, type: "income", description: `Paycheck · ${hours} h` });
    return { date: written, hours, gross, net };
  });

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
      { user_id: userId, name: "Emergency fund", target_amount: 1000, current_amount: 720, target_date: addDays(TODAY, 223) },
      { user_id: userId, name: "New laptop", target_amount: 900, current_amount: 600, target_date: addDays(TODAY, 87) },
    ])
  );
  must(
    await supabase.from("scheduled_payments").insert([
      { user_id: userId, name: "Mint Mobile", amount: 15, frequency: "monthly", next_due_date: nextDayOf(1), account_id: checking.id },
      { user_id: userId, name: "Spotify", amount: 12.99, frequency: "monthly", next_due_date: nextDayOf(5), account_id: card.id },
      { user_id: userId, name: "Gym membership", amount: 12, frequency: "monthly", next_due_date: addDays(TODAY, 3), account_id: card.id },
      { user_id: userId, name: "Spring tuition fee", amount: 175, frequency: "once", next_due_date: addDays(TODAY, 26), account_id: checking.id },
    ])
  );

  // Ten months with a first card, a good score: ready for the next step on Credit goals.
  must(await supabase.from("credit_scores").insert([
    { user_id: userId, scored_on: addDays(TODAY, -40), score: 704, source: "demo" },
    { user_id: userId, scored_on: addDays(TODAY, -10), score: 712, source: "demo" },
  ]));
  must(await supabase.from("card_profiles").insert({
    user_id: userId, name: "Chase Freedom Rise", role: "current", annual_fee: 0, base_rate: 1.5,
    url: "https://creditcards.chase.com/cash-back-credit-cards/freedom/rise", verified_on: "2026-12-21",
    opened_on: dayOf(-10, 12), notes: "demo",
  }));

  return `2 accounts, ${inserted.length} transactions, ${paycheckRows.length} paychecks, 2 goals, 4 scheduled payments`;
}
