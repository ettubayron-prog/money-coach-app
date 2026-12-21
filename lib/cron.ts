import "server-only";
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { createAdminClient } from "./supabase/admin";

// Shared by the two cron routes. Vercel calls them on schedule and sends
// "Authorization: Bearer <CRON_SECRET>" automatically when CRON_SECRET is
// set in the project. Anyone else gets 401.
export function checkCronSecret(request: NextRequest): NextResponse | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 500 });
  // timingSafeEqual needs equal lengths, and doesn't leak how much of a guess was right.
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}

// Money Coach has one user: the ALLOWED_EMAIL account.
export async function cronUser() {
  const supabase = createAdminClient();
  const email = process.env.ALLOWED_EMAIL?.toLowerCase();
  if (!email) throw new Error("ALLOWED_EMAIL is not set");
  const { data, error } = await supabase.auth.admin.listUsers();
  if (error) throw error;
  const user = data.users.find((u) => u.email?.toLowerCase() === email);
  if (!user) throw new Error(`No user for ${email}`);
  const { data: settings } = await supabase.from("user_settings").select("alert_email").eq("user_id", user.id).maybeSingle();
  return { supabase, userId: user.id, email, to: settings?.alert_email || process.env.ALERT_EMAIL_TO || email };
}

// A normal logged-in client for the cron user, so code written for the app
// (imports, sorting, RLS) runs unchanged. generateLink makes a one-time login
// token without sending any email; it's used right away and the session is
// signed out afterward.
export async function cronSession(email: string) {
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  const client = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: otpError } = await client.auth.verifyOtp({ type: "magiclink", token_hash: data.properties.hashed_token });
  if (otpError) throw otpError;
  return client;
}
