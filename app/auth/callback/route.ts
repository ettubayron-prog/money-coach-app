import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

// The magic link in your email lands here. We trade the one-time code
// for a login session cookie, then send you to the dashboard.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const supabase = await createClient();
  let ok = false;

  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  }

  // Google lets anyone sign in, so only your own email gets through.
  if (ok) {
    const { data } = await supabase.auth.getUser();
    if (data.user?.email?.toLowerCase() !== (process.env.ALLOWED_EMAIL ?? "").trim().toLowerCase()) {
      await supabase.auth.signOut();
      return NextResponse.redirect(`${origin}/login?error=denied`);
    }
  }

  return NextResponse.redirect(ok ? `${origin}/` : `${origin}/login?error=link`);
}
