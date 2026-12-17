import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import { ACCOUNT_TYPE_LABELS, type AccountType } from "@/lib/types";
import { PageHeader, Loading } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";

export default function AccountsPage() {
  return (
    <>
      <PageHeader
        title="Accounts"
        back="/more"
        action={<Link href="/accounts/new" className={buttonVariants({ variant: "outline" })}>Add</Link>}
      />
      <Suspense fallback={<Loading />}>
        <AccountList />
      </Suspense>
    </>
  );
}

async function AccountList() {
  const supabase = await createClient();
  const { data: accounts, error } = await supabase.from("accounts").select("*").order("created_at").order("name");
  if (error) throw error;

  if (accounts.length === 0) {
    return <p className="text-sm text-muted-foreground">No accounts yet. Add Chase checking and your Chase credit card.</p>;
  }

  return (
    <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
      {accounts.map((a) => (
        <li key={a.id}>
          <Link href={`/accounts/${a.id}`} className="flex items-center justify-between gap-3 p-4">
            <div>
              <p className="font-medium">{a.name}</p>
              <p className="text-xs text-muted-foreground">
                {ACCOUNT_TYPE_LABELS[a.type as AccountType]}
                {a.last4 && ` ···· ${a.last4}`}
              </p>
            </div>
            <div className="text-right">
              <p className="font-medium tabular-nums">{formatMoney(a.current_balance)}</p>
              {a.type === "credit" && <p className="text-xs text-muted-foreground">owed</p>}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
