import { NextResponse, type NextRequest } from "next/server";
import { checkCronSecret, cronSession, cronUser } from "@/lib/cron";
import { syncBank } from "@/lib/bank-sync";
import { plaidConfigured } from "@/lib/plaid";
import { runPaymentAlerts } from "@/lib/alerts";
import { todayNY } from "@/lib/dates";

// Daily, 8:00 am New York (see vercel.json): first syncs the bank, so new
// purchases arrive even if the app wasn't opened, then emails reminders.
// Add ?dry=1 to see the email without syncing or sending.
export const maxDuration = 120;

export async function GET(request: NextRequest) {
  const denied = checkCronSecret(request);
  if (denied) return denied;
  try {
    const { supabase, userId, email, to } = await cronUser();
    const dryRun = request.nextUrl.searchParams.has("dry");
    let sync: { saved: number; errors: string[] } | null = null;
    if (!dryRun && plaidConfigured()) {
      // A failed sync never blocks the reminders.
      try {
        const session = await cronSession(email);
        sync = await syncBank(session, userId);
        await session.auth.signOut({ scope: "local" });
      } catch (e) {
        console.error("cron bank sync failed:", e);
        sync = { saved: 0, errors: [e instanceof Error ? e.message : "sync failed"] };
      }
    }
    const result = await runPaymentAlerts(supabase, userId, to, todayNY(), { dryRun });
    return NextResponse.json({ ...result, sync, email: result.email?.text ?? null });
  } catch (e) {
    console.error("payment-alerts failed:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "failed" }, { status: 500 });
  }
}
