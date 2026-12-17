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
        action={<Link href="/transactions" className="text-sm text-muted-foreground underline-offset-4 hover:underline">History</Link>}
      />
      <QuickEntryForm />
      <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />or fill in the details<span className="h-px flex-1 bg-border" />
      </div>
      <Suspense fallback={<Loading />}>
        <AddForm />
      </Suspense>
    </>
  );
}

async function AddForm() {
  const supabase = await createClient();
  const [accounts, categories] = await Promise.all([
    supabase.from("accounts").select("id, name, type").order("created_at").order("name"),
    supabase.from("categories").select("id, name").order("sort_order"),
  ]);
  if (accounts.error) throw accounts.error;
  if (categories.error) throw categories.error;

  return <EntryForm accounts={accounts.data} categories={categories.data} today={todayNY()} />;
}
