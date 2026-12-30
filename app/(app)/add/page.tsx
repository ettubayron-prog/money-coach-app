import { DEMO } from "@/lib/demo-mode";
import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { todayNY } from "@/lib/dates";
import { PageHeader, Loading } from "@/components/page-header";
import { EntryForm } from "./entry-form";
import { QuickEntryForm } from "./quick-entry-form";

export default function AddPage() {
  return (
    <>
      <PageHeader
        title="Add"
        action={<Link href="/transactions" className="flex h-11 items-center text-sm text-primary">History</Link>}
      />
      <Suspense fallback={<Loading />}>
        <AddForms />
      </Suspense>
    </>
  );
}

async function AddForms() {
  const supabase = await createClient();
  const [accounts, categories] = await Promise.all([
    supabase.from("accounts").select("id, name, type").order("created_at").order("name"),
    supabase.from("categories").select("id, name").order("sort_order"),
  ]);
  if (accounts.error) throw accounts.error;
  if (categories.error) throw categories.error;

  return (
    <div className="flex flex-col gap-4">
      <QuickEntryForm categories={categories.data} />
      {DEMO && <p className="-mt-2 text-xs text-muted-foreground">In the demo, fixed rules read this line. The real app uses Claude.</p>}
      <details>
        <summary className="flex h-11 cursor-pointer list-none items-center text-sm text-primary [&::-webkit-details-marker]:hidden">
          Or fill in the details
        </summary>
        <div className="pt-2">
          <EntryForm accounts={accounts.data} categories={categories.data} today={todayNY()} />
        </div>
      </details>
    </div>
  );
}
