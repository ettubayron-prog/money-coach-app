import { Suspense } from "react";
import { BottomNav, NavBar } from "@/components/bottom-nav";

// Shared frame for every logged-in screen: narrow column + bottom tabs.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <main className="mx-auto w-full max-w-md flex-1 px-5 pt-6 pb-28">{children}</main>
      <Suspense fallback={<NavBar pathname="" />}>
        <BottomNav />
      </Suspense>
    </>
  );
}
