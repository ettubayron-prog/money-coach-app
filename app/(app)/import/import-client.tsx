"use client";

import { useMemo, useState, useTransition } from "react";
import Papa from "papaparse";
import type { Account } from "@/lib/types";
import type { PreviewRow } from "@/lib/import/commit";
import type { SortResult } from "@/lib/categorize";
import { applyMapping, detectColumns, type ColumnMapping, type Detected, type SignMode } from "@/lib/import/parse";
import { createClient } from "@/lib/supabase/client";
import { Field, NativeSelect } from "@/components/form";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/format";
import { formatShortDate } from "@/lib/dates";
import { previewRows, readPdf, saveRows } from "./actions";
import { PreviewList } from "./preview-list";

type Mode = "sheet" | "pdf";
type Pending = { preview: PreviewRow[]; rows: { date: string; description: string; amount: number }[]; kind: "csv" | "excel" | "pdf"; fileName: string; importId?: string };

export function ImportClient({ accounts, userId }: { accounts: Pick<Account, "id" | "name" | "type">[]; userId: string }) {
  const [mode, setMode] = useState<Mode>("sheet");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [pending, setPending] = useState<Pending | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, startTransition] = useTransition();

  if (accounts.length === 0) {
    return <p className="text-sm text-muted-foreground">Add an account first (More → Accounts).</p>;
  }

  function save(includeLogged: boolean) {
    if (!pending) return;
    startTransition(async () => {
      const res = await saveRows({ accountId, rows: pending.rows, includeLogged, kind: pending.kind, fileName: pending.fileName, importId: pending.importId });
      if (!res.ok) return setMessage({ ok: false, text: res.message });
      setPending(null);
      setMessage({
        ok: true,
        text: `Saved ${plural(res.data.saved, "transaction")}.` +
          (res.data.duplicates ? ` Skipped ${plural(res.data.duplicates, "duplicate")}.` : "") +
          (res.data.skippedLogged ? ` Skipped ${res.data.skippedLogged} you'd already logged.` : "") +
          res.data.paychecksUpdated
            .map((p) => ` Your ${formatShortDate(p.payDate)} paycheck now uses the real take-home from the bank (${formatMoney(p.net)}).`)
            .join("") +
          sortedMessage(res.data.sorted),
      });
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 rounded-2xl bg-muted p-1" role="tablist">
        {(["sheet", "pdf"] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => { setMode(m); setPending(null); setMessage(null); }}
            className={cn("h-9 rounded-xl text-sm", mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
          >
            {m === "sheet" ? "CSV / Excel" : "PDF statement"}
          </button>
        ))}
      </div>

      <Field label="Which account is this file from?" htmlFor="import_account">
        <NativeSelect id="import_account" value={accountId} onChange={(e) => setAccountId(e.target.value)} disabled={!!pending}>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </NativeSelect>
      </Field>

      {pending ? (
        <PreviewList preview={pending.preview} saving={busy} onSave={save} onCancel={() => setPending(null)} />
      ) : mode === "sheet" ? (
        <SheetImport accountId={accountId} accountType={accounts.find((a) => a.id === accountId)?.type} onPreview={setPending} onMessage={setMessage} />
      ) : (
        <PdfImport accountId={accountId} userId={userId} onPreview={setPending} onMessage={setMessage} />
      )}

      {message && <p role="status" className={message.ok ? "text-sm" : "text-sm text-destructive"}>{message.text}</p>}
    </div>
  );
}

// "Sorted 12 into categories (5 by your rules). 3 wait in the Review tab."
function sortedMessage(s: SortResult) {
  const sorted = s.byRule + s.byAi;
  let text = sorted ? ` Sorted ${sorted} into categories${s.byRule ? ` (${s.byRule} by your rules)` : ""}.` : "";
  if (s.toReview) text += ` ${s.toReview} wait in the Review tab.`;
  if (s.aiError) text += ` (${s.aiError})`;
  return text;
}

// "1 duplicate", "2 duplicates"
function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

// ───────────────────────── CSV / Excel ─────────────────────────

// One Excel cell → plain text. Excel stores some cells as objects:
// mixed bold/plain text (richText), links, formulas (with their result) and errors.
function cellText(v: unknown): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v !== "object") return String(v);
  if ("richText" in v && Array.isArray(v.richText)) return v.richText.map((part: { text?: string }) => part.text ?? "").join("");
  if ("text" in v) return cellText(v.text); // a link; its text can itself be rich text
  if ("result" in v) return cellText(v.result); // a formula: use what it calculated
  return ""; // an error like #N/A, or something unknown: leave it blank
}

async function readSheet(file: File): Promise<string[][]> {
  if (/\.xlsx$/i.test(file.name)) {
    // Loaded only when needed, to keep the app fast on phones.
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const sheet = wb.worksheets[0];
    const rows: string[][] = [];
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = [];
      for (let c = 1; c <= sheet.columnCount; c++) {
        cells.push(cellText(row.getCell(c).value));
      }
      rows.push(cells);
    });
    return rows;
  }
  return new Promise((resolve, reject) =>
    Papa.parse<string[]>(file, { skipEmptyLines: true, complete: (r) => resolve(r.data), error: reject })
  );
}

function SheetImport({ accountId, accountType, onPreview, onMessage }: {
  accountId: string;
  accountType?: string;
  onPreview: (p: Pending) => void;
  onMessage: (m: { ok: boolean; text: string } | null) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [raw, setRaw] = useState<string[][]>([]);
  const [detected, setDetected] = useState<Detected | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [checking, startTransition] = useTransition();

  const result = useMemo(
    () => (detected && mapping ? applyMapping(raw, detected.headerRow, mapping) : null),
    [raw, detected, mapping]
  );

  async function onFile(f: File | undefined) {
    onMessage(null);
    if (!f) return;
    try {
      const rows = await readSheet(f);
      const d = detectColumns(rows);
      setFile(f);
      setRaw(rows);
      setDetected(d);
      setMapping(d?.mapping ?? null);
      if (!d) onMessage({ ok: false, text: "Couldn't find date, description and amount columns in this file." });
    } catch {
      onMessage({ ok: false, text: "Couldn't read that file. Use a .csv or .xlsx file." });
    }
  }

  function check() {
    if (!result || !file) return;
    startTransition(async () => {
      const res = await previewRows(accountId, result.parsed);
      if (!res.ok) return onMessage({ ok: false, text: res.message });
      onPreview({ preview: res.data, rows: result.parsed, kind: /\.xlsx$/i.test(file.name) ? "excel" : "csv", fileName: file.name });
    });
  }

  const set = (key: keyof ColumnMapping) => (e: React.ChangeEvent<HTMLSelectElement>) =>
    setMapping((m) => m && { ...m, [key]: key === "signMode" ? (e.target.value as SignMode) : Number(e.target.value) });
  // A Chase card file in a checking account (or the reverse) is almost always a mis-pick.
  const wrongAccount =
    (detected?.preset === "Chase credit card" && accountType !== "credit") ||
    (detected?.preset === "Chase checking" && accountType !== "checking");
  const columnOptions = detected?.headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>);

  return (
    <div className="flex flex-col gap-4">
      <input
        type="file"
        accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={(e) => onFile(e.target.files?.[0])}
        className="text-sm file:mr-3 file:h-10 file:rounded-lg file:border file:bg-background file:px-3"
      />
      <p className="-mt-2 text-xs text-muted-foreground">
        Chase: Accounts → (your account) → Download account activity → CSV.
      </p>

      {detected && mapping && (
        <div className="flex flex-col gap-3 rounded-2xl bg-card shadow-sm p-3">
          <p className="text-sm font-medium">
            {detected.preset ? `Recognized: ${detected.preset} export ✓` : "Check the columns:"}
          </p>
          {wrongAccount && (
            <p className="text-sm text-destructive" role="alert">
              This looks like a {detected.preset} file, but a different kind of account is selected above. Check the account before saving.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date" htmlFor="map_date"><NativeSelect id="map_date" value={mapping.date} onChange={set("date")}>{columnOptions}</NativeSelect></Field>
            <Field label="Description" htmlFor="map_desc"><NativeSelect id="map_desc" value={mapping.description} onChange={set("description")}>{columnOptions}</NativeSelect></Field>
          </div>
          {mapping.signMode === "debit-credit" ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Money out" htmlFor="map_debit"><NativeSelect id="map_debit" value={mapping.debit} onChange={set("debit")}>{columnOptions}</NativeSelect></Field>
              <Field label="Money in" htmlFor="map_credit"><NativeSelect id="map_credit" value={mapping.credit} onChange={set("credit")}>{columnOptions}</NativeSelect></Field>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount" htmlFor="map_amount"><NativeSelect id="map_amount" value={mapping.amount} onChange={set("amount")}>{columnOptions}</NativeSelect></Field>
              <Field label="Purchases show as" htmlFor="map_sign">
                <NativeSelect id="map_sign" value={mapping.signMode} onChange={set("signMode")}>
                  <option value="negative-is-spending">Negative (−12.00)</option>
                  <option value="positive-is-spending">Positive (12.00)</option>
                </NativeSelect>
              </Field>
            </div>
          )}
          {result && (
            <p className="text-xs text-muted-foreground">
              {result.parsed.length} rows read{result.skipped ? `, ${result.skipped} skipped (missing date or amount)` : ""}.
              {result.parsed[0] && ` First: ${result.parsed[0].date} · ${result.parsed[0].description} · ${result.parsed[0].amount}`}
            </p>
          )}
          <button
            onClick={check}
            disabled={checking || !result?.parsed.length}
            className="h-11 rounded-lg bg-primary text-base text-primary-foreground disabled:opacity-50"
          >
            {checking ? "Checking…" : "Check for duplicates"}
          </button>
        </div>
      )}
    </div>
  );
}

// ───────────────────────── PDF ─────────────────────────

function PdfImport({ accountId, userId, onPreview, onMessage }: {
  accountId: string;
  userId: string;
  onPreview: (p: Pending) => void;
  onMessage: (m: { ok: boolean; text: string } | null) => void;
}) {
  const [step, setStep] = useState<"idle" | "uploading" | "reading">("idle");

  async function onFile(file: File | undefined) {
    onMessage(null);
    if (!file) return;
    if (file.type !== "application/pdf") return onMessage({ ok: false, text: "Choose a PDF file." });
    if (file.size > 20 * 1024 * 1024) return onMessage({ ok: false, text: "That PDF is over 20 MB." });

    // Upload straight to your private folder in Supabase Storage.
    setStep("uploading");
    const path = `${userId}/${crypto.randomUUID()}.pdf`;
    const { error } = await createClient().storage.from("statements").upload(path, file, { contentType: "application/pdf" });
    if (error) {
      setStep("idle");
      return onMessage({ ok: false, text: `Upload failed: ${error.message}` });
    }

    setStep("reading");
    const res = await readPdf({ accountId, storagePath: path, fileName: file.name });
    setStep("idle");
    if (!res.ok) return onMessage({ ok: false, text: res.message });
    if (res.data.note) onMessage({ ok: true, text: res.data.note });
    onPreview({
      preview: res.data.preview,
      rows: res.data.rows,
      kind: "pdf",
      fileName: file.name,
      importId: res.data.importId,
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <input
        type="file"
        accept="application/pdf"
        disabled={step !== "idle"}
        onChange={(e) => onFile(e.target.files?.[0])}
        className="text-sm file:mr-3 file:h-10 file:rounded-lg file:border file:bg-background file:px-3"
      />
      <p className="text-xs text-muted-foreground">
        The PDF is stored privately, and Claude reads the transactions out of it. Only the last 4 digits of any card number are kept.
      </p>
      {step !== "idle" && (
        <p className="text-sm" role="status">
          {step === "uploading" ? "Uploading…" : "Claude is reading your statement. This can take up to a minute…"}
        </p>
      )}
    </div>
  );
}
