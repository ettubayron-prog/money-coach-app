import { ConfirmButton } from "@/components/confirm-button";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Loading } from "@/components/page-header";
import { AccountForm } from "../account-form";
import { deleteAccount } from "../actions";

export default function EditAccountPage({ params }: PageProps<"/accounts/[id]">) {
  return (
    <>
      <PageHeader title="Edit account" back="/accounts" />
      <Suspense fallback={<Loading />}>
        <EditAccount params={params} />
      </Suspense>
    </>
  );
}

async function EditAccount({ params }: { params: PageProps<"/accounts/[id]">["params"] }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: account } = await supabase.from("accounts").select("*").eq("id", id).maybeSingle();
  if (!account) notFound();

  return (
    <div className="flex flex-col gap-8">
      <AccountForm account={account} />
      <form action={deleteAccount} className="border-t pt-6">
        <input type="hidden" name="id" value={account.id} />
        <p className="mb-2 text-xs text-muted-foreground">Deleting an account also deletes all of its transactions.</p>
        <ConfirmButton message="Delete this account and all its transactions? This can't be undone." variant="destructive" className="h-11 w-full text-base">
          Delete account
        </ConfirmButton>
      </form>
    </div>
  );
}
