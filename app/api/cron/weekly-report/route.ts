import { NextResponse, type NextRequest } from "next/server";
import { checkCronSecret, cronUser } from "@/lib/cron";
import { runWeeklyReport } from "@/lib/report";
import { hourNY, todayNY } from "@/lib/dates";

// Sundays, 8 pm New York. vercel.json calls this at 00:00 and 01:00 UTC on Monday, and
// only the call that lands at 8 pm in New York does anything. Add ?dry=1 to see the email without sending it.
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const denied = checkCronSecret(request);
  if (denied) return denied;
  const dryRun = request.nextUrl.searchParams.has("dry");
  if (!dryRun && hourNY() !== 20) return NextResponse.json({ sent: false, reason: "Not 8 pm in New York." });
  try {
    const { supabase, userId, to } = await cronUser();
    const result = await runWeeklyReport(supabase, userId, to, todayNY(), { dryRun });
    return NextResponse.json({ ...result, email: result.email?.text ?? null });
  } catch (e) {
    console.error("weekly-report failed:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "failed" }, { status: 500 });
  }
}
