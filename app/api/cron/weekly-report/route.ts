import { NextResponse, type NextRequest } from "next/server";
import { checkCronSecret, cronUser } from "@/lib/cron";
import { runWeeklyReport } from "@/lib/report";
import { todayNY } from "@/lib/dates";

// Sundays, 8:00 pm New York (see vercel.json). Add ?dry=1 to see the email without sending it.
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const denied = checkCronSecret(request);
  if (denied) return denied;
  try {
    const { supabase, userId, to } = await cronUser();
    const result = await runWeeklyReport(supabase, userId, to, todayNY(), { dryRun: request.nextUrl.searchParams.has("dry") });
    return NextResponse.json({ ...result, email: result.email?.text ?? null });
  } catch (e) {
    console.error("weekly-report failed:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "failed" }, { status: 500 });
  }
}
