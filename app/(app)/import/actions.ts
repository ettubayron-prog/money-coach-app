"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { commitImport, previewImport, type PreviewRow } from "@/lib/import/commit";
import { extractStatement } from "@/lib/import/pdf";
import type { ImportRow } from "@/lib/import/parse";
import { AiUnavailableError } from "@/lib/ai/claude";
import type { SortResult } from "@/lib/categorize";

const rowsSchema = z
  .array(z.object({ date: z.iso.date(), description: z.string().min(1).max(300), amount: z.number().finite() }))
  .max(5000, "That's more than 5,000 rows. Split the file into smaller date ranges.");

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

function fail(e: unknown): { ok: false; message: string } {
  if (e instanceof AiUnavailableError || e instanceof z.ZodError || e instanceof Error) {
    return { ok: false, message: e instanceof z.ZodError ? e.issues[0].message : e.message };
  }
  return { ok: false, message: "Something went wrong." };
}

// Spreadsheet step 2: check the rows for duplicates before saving.
export async function previewRows(accountId: string, rows: unknown): Promise<Result<PreviewRow[]>> {
  try {
    const supabase = await createClient();
    return { ok: true, data: await previewImport(supabase, z.uuid().parse(accountId), rowsSchema.parse(rows)) };
  } catch (e) {
    return fail(e);
  }
}

// PDF step 2: Claude reads the uploaded statement and returns the preview.
export async function readPdf(input: { accountId: string; storagePath: string; fileName: string }): Promise<
  Result<{ importId: string; preview: PreviewRow[]; rows: ImportRow[]; note: string | null }>
> {
  if (!z.uuid().safeParse(input.accountId).success) return { ok: false, message: "Pick an account first." };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  // The file must be inside your own folder in the private bucket.
  if (!userId || !input.storagePath.startsWith(`${userId}/`)) return { ok: false, message: "That file isn't yours." };

  const { data: imp, error } = await supabase
    .from("imports")
    .insert({ account_id: input.accountId, kind: "pdf", file_name: input.fileName, storage_path: input.storagePath, status: "pending" })
    .select("id")
    .single();
  if (error) return { ok: false, message: error.message };

  try {
    const statement = await extractStatement(supabase, input.storagePath);
    const preview = await previewImport(supabase, input.accountId, statement.rows);

    // Credit card statements also update the "pay in full" numbers.
    const { data: account } = await supabase
      .from("accounts")
      .select("type, last4, last_statement_date")
      .eq("id", input.accountId)
      .single();
    const notes: string[] = [];
    // Only a statement at least as new as the saved one updates the card.
    const isNewest = !account?.last_statement_date || (statement.closingDate ?? "") >= account.last_statement_date;
    if (account?.type === "credit" && statement.statementBalance !== null && statement.closingDate && isNewest) {
      await supabase
        .from("accounts")
        .update({ last_statement_balance: statement.statementBalance, last_statement_date: statement.closingDate })
        .eq("id", input.accountId);
      notes.push(`Statement balance ${statement.statementBalance.toFixed(2)} (closed ${statement.closingDate}) saved to the card.`);
    }
    if (account && !account.last4 && statement.last4) {
      await supabase.from("accounts").update({ last4: statement.last4 }).eq("id", input.accountId);
    } else if (account?.last4 && statement.last4 && account.last4 !== statement.last4) {
      notes.push(`Heads up: this statement is for ···· ${statement.last4}, but the account is ···· ${account.last4}.`);
    }

    await supabase.from("imports").update({ status: "preview", transactions_detected: preview.length }).eq("id", imp.id);
    return { ok: true, data: { importId: imp.id, preview, rows: statement.rows, note: notes.join(" ") || null } };
  } catch (e) {
    const result = fail(e);
    await supabase.from("imports").update({ status: "failed", error: result.message }).eq("id", imp.id);
    return result;
  }
}

// Final step for both: save the new rows.
export async function saveRows(input: {
  accountId: string;
  rows: unknown;
  includeLogged: boolean;
  kind: "csv" | "excel" | "pdf";
  fileName: string;
  importId?: string;
}): Promise<
  Result<{ saved: number; duplicates: number; skippedLogged: number; paychecksUpdated: { payDate: string; net: number }[]; sorted: SortResult }>
> {
  try {
    const supabase = await createClient();
    const result = await commitImport(supabase, {
      accountId: z.uuid().parse(input.accountId),
      rows: rowsSchema.parse(input.rows),
      includeLogged: input.includeLogged,
      kind: input.kind,
      fileName: input.fileName.slice(0, 200),
      importId: input.importId,
    });
    refresh();
    return { ok: true, data: result };
  } catch (e) {
    return fail(e);
  }
}

// Undo: deleting the import deletes every transaction it created.
export async function undoImport(formData: FormData) {
  const supabase = await createClient();
  const id = String(formData.get("id"));
  const { data: imp } = await supabase.from("imports").select("storage_path").eq("id", id).single();
  if (imp?.storage_path) await supabase.storage.from("statements").remove([imp.storage_path]);

  // A deposit that a logged paycheck is attached to stays: it's that paycheck's money now.
  const { data: txs } = await supabase.from("transactions").select("id").eq("import_id", id);
  if (txs?.length) {
    const { data: linked } = await supabase.from("paychecks").select("transaction_id").in("transaction_id", txs.map((t) => t.id));
    const keep = (linked ?? []).flatMap((p) => (p.transaction_id ? [p.transaction_id] : []));
    if (keep.length) await supabase.from("transactions").update({ import_id: null }).in("id", keep);
  }
  const { error } = await supabase.from("imports").delete().eq("id", id);
  if (error) throw error;
  refresh();
}
