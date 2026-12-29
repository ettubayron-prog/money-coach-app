// Stands in for lib/supabase/admin.ts: the demo has no admin access to anything.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

export function createAdminClient(): SupabaseClient<Database> {
  throw new Error("Off in the demo.");
}
