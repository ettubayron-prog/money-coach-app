// Shared by the one-off data scripts. Uses the secret key, so it only runs on your computer.
import { createClient } from "@supabase/supabase-js";
import { writeFileSync } from "node:fs";
import type { Database } from "../lib/database.types.ts";

export const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});

export async function getUserId(): Promise<string> {
  const email = process.env.ALLOWED_EMAIL!.toLowerCase();
  const { data, error } = await supabase.auth.admin.listUsers();
  if (error) throw error;
  const user = data.users.find((u) => u.email?.toLowerCase() === email);
  if (!user) throw new Error("No Supabase user for ALLOWED_EMAIL.");
  return user.id;
}

export function must<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data as T;
}

// "--month=2026-1" would otherwise match October to December.
export function monthArg(fallback: string): string {
  const month = process.argv.find((a) => a.startsWith("--month="))?.slice(8) ?? fallback;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error(`--month must look like 2026-12, not "${month}".`);
  return month;
}

// The API returns at most 1000 rows at a time.
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const batch = must(await page(from, from + 999));
    rows.push(...batch);
    if (batch.length < 1000) return rows;
  }
}

// What the rows looked like before, in case a change has to be undone.
export function backup(name: string, data: unknown) {
  const file = `backup-${name}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  writeFileSync(file, JSON.stringify(data, null, 2), { flag: "wx" });
  console.log(`Backup written: ${file}`);
}
