import { Suspense } from "react";
import { BottomNav, NavBar } from "@/components/bottom-nav";
import { createClient } from "@/lib/supabase/server";

// Shared frame for every logged-in screen: narrow column + bottom tabs.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <main className="mx-auto w-full max-w-md flex-1 px-4 pt-6 pb-24">{children}</main>
      <Suspense fallback={<NavBar pathname="" />}>
        <Nav />
      </Suspense>
    </>
  );
}

async function Nav() {
  const supabase = await createClient();
  const { count } = await supabase.from("transactions").select("id", { count: "exact", head: true }).eq("needs_review", true);
  return <BottomNav toReview={count ?? 0} />;
}
