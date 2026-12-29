// Stands in for lib/supabase/session.ts: the demo has no login and nothing private.
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path.startsWith("/login") || path.startsWith("/auth")) return NextResponse.redirect(new URL("/", request.url));
  return NextResponse.next({ request });
}
