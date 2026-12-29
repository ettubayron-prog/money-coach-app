import { DEMO } from "@/lib/demo-mode";
import { ConfirmButton } from "@/components/confirm-button";
import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { listConnections } from "@/lib/bank-sync";
import { plaidConfigured, plaidEnv } from "@/lib/plaid";
import { PageHeader, Loading } from "@/components/page-header";
import { CardRemindersCallout } from "@/components/card-reminders-callout";
import { disconnect } from "./actions";
import { ConnectBank, SyncButton } from "./bank-client";

export default function BankPage() {
  return (
    <>
      <PageHeader title="Bank sync" back="/more" />
      <Suspense fallback={<Loading />}>
        <Bank />
      </Suspense>
    </>
  );
}

async function Bank() {
  const supabase = await createClient();
  if (DEMO) {
    return (
      <div className="flex flex-col gap-3 text-sm">
        <p className="rounded-2xl bg-card p-4 font-medium shadow-sm">Bank sync is off in this demo.</p>
        <p>
          In the real app you connect your bank through Plaid. New purchases and balances then arrive on their own, when you open Home
          (every 6 hours at most) or when you tap Sync now.
        </p>
        <p className="text-muted-foreground">
          Plaid gets read access only, so it can&apos;t move money. Your bank password goes to your bank through Plaid&apos;s window, never
          to Money Coach. The saved bank token is encrypted.
        </p>
        <Link href="/import" className="flex min-h-11 items-center text-primary">Try importing a sample file instead</Link>
      </div>
    );
  }
  if (!plaidConfigured()) {
    return <p className="text-sm text-muted-foreground">Bank sync is off: add PLAID_CLIENT_ID, PLAID_SECRET and TOKEN_ENCRYPTION_KEY to .env.local.</p>;
  }
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) throw new Error("Log in again.");
  const [connections, accounts] = await Promise.all([
    listConnections(userId),
    supabase.from("accounts").select("id, name, type, statement_closing_day, payment_due_day"),
  ]);
  if (accounts.error) throw accounts.error;
  const sandbox = plaidEnv() === "sandbox";
  const fmt = (iso: string) =>
    new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">
        New transactions and balances arrive on their own: when you open Home (every 6 hours at most) or when you tap Sync now. Plaid only gets
        read access; it can&apos;t move money. Your bank password goes to your bank through Plaid&apos;s window, never to Money Coach.
      </p>
      {sandbox && (
        <p className="rounded-lg bg-muted p-3 text-xs">
          Sandbox mode: only Plaid&apos;s fake bank works (login <code>user_good</code> / <code>pass_good</code>). Real Chase comes when PLAID_ENV is set
          to production.
        </p>
      )}

      {connections.length > 0 && (
        <section className="flex flex-col gap-3">
          <ul className="flex flex-col gap-3">
            {connections.map((c) => (
              <li key={c.id} className="flex flex-col gap-2 rounded-2xl bg-card shadow-sm p-4">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{c.institution_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {Object.values(c.account_map)
                        .map((m) => accounts.data.find((a) => a.id === m.account_id)?.name ?? "Deleted account")
                        .join(" · ")}
                    </p>
                    <p className="text-xs text-muted-foreground">{c.last_synced_at ? `Last sync ${fmt(c.last_synced_at)}` : "Not synced yet"}</p>
                    {c.last_error && <p className="text-xs text-destructive">{c.last_error}</p>}
                  </div>
                  <form action={disconnect}>
                    <input type="hidden" name="id" value={c.id} />
                    <ConfirmButton message="Disconnect this bank? Your transactions stay." variant="ghost" size="sm">Disconnect</ConfirmButton>
                  </form>
                </div>
              </li>
            ))}
          </ul>
          <SyncButton />
        </section>
      )}

      <ConnectBank sandbox={sandbox} />
      {/* Shows up right after a connection creates a card: the bank doesn't send its dates. */}
      <CardRemindersCallout accounts={accounts.data} />
      <p className="text-xs text-muted-foreground">
        To avoid duplicates, an account connected for the first time only takes transactions after the newest one you already had in it.
        Connecting it again also looks back 7 days for purchases that posted late. Pending charges are added once they post. Synced transactions show under Import → Recent imports, where Undo works as usual. Disconnecting keeps what was already saved.
      </p>
    </div>
  );
}
