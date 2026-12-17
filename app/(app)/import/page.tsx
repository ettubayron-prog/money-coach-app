import { ConfirmButton } from "@/components/confirm-button";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatShortDate, todayNY } from "@/lib/dates";
import { PageHeader, Loading } from "@/components/page-header";
import { ImportClient } from "./import-client";
import { undoImport } from "./actions";

// Reading a long PDF with Claude can take a while.
export const maxDuration = 120;

export default function ImportPage() {
  return (
    <>
      <PageHeader title="Import" />
      <Suspense fallback={<Loading />}>
        <Importer />
      </Suspense>
    </>
  );
}

async function Importer() {
  const supabase = await createClient();
  const [{ data: claims }, accounts, imports] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.from("accounts").select("id, name, type").order("created_at").order("name"),
    supabase
      .from("imports")
      .select("id, file_name, kind, status, transactions_detected, created_at, storage_path, accounts(name)")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);
  if (accounts.error) throw accounts.error;
  if (imports.error) throw imports.error;

  return (
    <div className="flex flex-col gap-10">
      <ImportClient accounts={accounts.data} userId={claims?.claims.sub ?? ""} />

      {imports.data.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-medium">Recent imports</h2>
          <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
            {imports.data.map((imp) => (
              <li key={imp.id} className="flex items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{imp.file_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatShortDate(todayNY(new Date(imp.created_at)))} · {imp.accounts?.name} · {imp.status}
                    {imp.status === "saved" && ` · ${imp.transactions_detected} rows`}
                  </p>
                </div>
                {imp.storage_path && (
                  // Opens the PDF through a link that expires in 60 seconds.
                  <a href={`/api/statements/${imp.id}`} target="_blank" rel="noreferrer" className="text-xs underline underline-offset-4">
                    PDF
                  </a>
                )}
                <form action={undoImport}>
                  <input type="hidden" name="id" value={imp.id} />
                  <ConfirmButton message="Undo this import? Its transactions are deleted." variant="ghost" size="sm">Undo</ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Undo deletes the import and every transaction it added.</p>
        </section>
      )}
    </div>
  );
}
