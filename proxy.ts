import { updateSession as proxy } from "@/lib/supabase/session";

export { proxy };

export const config = {
  // Skip static files, app icons/manifest (the phone fetches them logged out) and API routes (crons check their own secret).
  matcher: ["/((?!api|manifest.webmanifest|icon|apple-icon|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|ico|webp)$).*)"],
};
