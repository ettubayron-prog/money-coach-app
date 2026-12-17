import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Opens a stored PDF statement. The bucket is private, so we make a signed
// link that works for 60 seconds and send the browser there. RLS and the
// storage policies make sure only your own imports and files can be found.
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/statements/[id]">) {
  const { id } = await ctx.params;
  const supabase = await createClient();

  const { data: imp } = await supabase.from("imports").select("storage_path").eq("id", id).maybeSingle();
  if (!imp?.storage_path) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data, error } = await supabase.storage.from("statements").createSignedUrl(imp.storage_path, 60);
  if (error || !data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
