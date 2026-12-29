// Stands in for lib/cron.ts: the demo sends no scheduled email.
import { NextResponse, type NextRequest } from "next/server";

export function checkCronSecret(request: NextRequest): NextResponse | null {
  void request;
  return NextResponse.json({ error: "Off in the demo." }, { status: 401 });
}
export async function cronUser(): Promise<never> {
  throw new Error("Off in the demo.");
}
export async function cronSession(email: string): Promise<never> {
  void email;
  throw new Error("Off in the demo.");
}
