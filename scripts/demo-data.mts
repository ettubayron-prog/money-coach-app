// Demo data so you can try every screen without your real numbers.
//
//   npm run demo:seed    → adds ~3 months of fake data
//   npm run demo:clear -- --yes → deletes ALL accounts, transactions, paychecks,
//                                 goals, payments, rules and bank connections (keeps categories,
//                                 settings and the AI usage log, which is real money)
//
// Run demo:clear before you start entering your real data.
// Dates are built around today: three full months plus this month so far.
// Uses the secret key from .env.local, so it only runs on your computer.

import { createClient } from "@supabase/supabase-js";
import type { Database } from "../lib/database.types.ts";
import { seedDemo } from "../demo/seed.ts";

const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});

async function getUserId(): Promise<string> {
  const email = process.env.ALLOWED_EMAIL!.toLowerCase();
  const { data, error } = await supabase.auth.admin.listUsers();
  if (error) throw error;
  const user = data.users.find((u) => u.email?.toLowerCase() === email);
  if (!user) throw new Error(`No Supabase user for ${email}. Create it in Authentication → Users.`);
  return user.id;
}

const TODAY = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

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
  // Only the rows the demo added: a score or card you typed in stays.
  must(await supabase.from("credit_scores").delete().eq("user_id", userId).eq("source", "demo"));
  must(await supabase.from("card_profiles").delete().eq("user_id", userId).eq("notes", "demo"));
  must(await supabase.from("user_settings").update({ take_home_percent: 82 }).eq("user_id", userId));
  console.log("Cleared. Categories, settings, your own credit goals data and the AI usage log were kept (take-home reset to 82%).");
}

const command = process.argv[2];
const userId = await getUserId();
if (command === "seed") {
  console.log(`Demo data added: ${await seedDemo(supabase, userId, TODAY)}.`);
} else if (command === "clear") {
  if (!process.argv.includes("--yes")) {
    console.log("This deletes ALL your accounts and transactions. Run again with: npm run demo:clear -- --yes");
  } else {
    await clear(userId);
  }
} else {
  console.log("Usage: npm run demo:seed  |  npm run demo:clear -- --yes");
}
