// Stands in for lib/supabase/server.ts in the demo build.
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { todayNY } from "@/lib/dates";
import { openDemo } from "./state";
import { readSaved, writeSaved } from "./cookies";

type Demo = Awaited<ReturnType<typeof openDemo>>;
// One database per request and saved text, so clients in the same request agree.
const open = new WeakMap<object, { saved: string; demo: Promise<Demo> }>();

export async function createClient() {
  await connection();
  const store = await cookies();
  const saved = readSaved(store);
  let entry = open.get(store);
  if (!entry || entry.saved !== saved) {
    const made = {
      saved,
      demo: openDemo(todayNY(), saved, (text) => {
        if (!writeSaved(store, text)) return false;
        made.saved = readSaved(store);
        return true;
      }),
    };
    entry = made;
    open.set(store, made);
  }
  return (await entry.demo).client as unknown as SupabaseClient<Database>;
}
