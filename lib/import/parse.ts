// Reading bank spreadsheets (runs in the browser, no secrets here).
//
// Every importer turns a file into ImportRows with one sign convention:
//   amount < 0  → money LEFT the account (purchase, fee, payment you sent)
//   amount > 0  → money CAME IN (paycheck, refund, card payment received)

export type ImportRow = { date: string; description: string; amount: number; plaid_transaction_id?: string };

export type SignMode = "negative-is-spending" | "positive-is-spending" | "debit-credit";

export type ColumnMapping = {
  date: number;
  description: number;
  amount: number; // -1 when using separate debit/credit columns
  debit: number;
  credit: number;
  signMode: SignMode;
};

export type Detected = {
  headerRow: number;
  headers: string[];
  mapping: ColumnMapping;
  preset: string | null; // e.g. "Chase credit card"
};

// One Excel cell → plain text. Excel stores some cells as objects:
// mixed bold/plain text (richText), links, formulas (with their result) and errors.
export function cellText(v: unknown): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v !== "object") return String(v);
  if ("richText" in v && Array.isArray(v.richText)) return v.richText.map((part: { text?: string }) => part.text ?? "").join("");
  if ("text" in v) return cellText(v.text); // a link; its text can itself be rich text
  if ("result" in v) return cellText(v.result); // a formula: use what it calculated
  return ""; // an error like #N/A, or something unknown: leave it blank
}

const find = (headers: string[], patterns: RegExp[]) => {
  for (const p of patterns) {
    const i = headers.findIndex((h) => p.test(h));
    if (i !== -1) return i;
  }
  return -1;
};

function detectInRow(raw: string[]): Omit<Detected, "headerRow"> | null {
  const headers = raw.map((h) => String(h ?? "").trim());
  const lower = headers.map((h) => h.toLowerCase());

  const date = find(lower, [/^transaction date$/, /^trans\.? date$/, /^date$/, /^posting date$/, /^post date$/, /date/]);
  const description = find(lower, [/^description$/, /^merchant/, /^payee/, /^name$/, /^memo$/, /description/]);
  const amount = find(lower, [/^amount$/, /amount/]);
  const debit = find(lower, [/^debit/, /withdrawal/, /money out/]);
  const credit = find(lower, [/^credit/, /deposit/, /money in/]);
  if (date === -1 || description === -1 || (amount === -1 && (debit === -1 || credit === -1))) return null;

  // Chase exports: both use negative amounts for money going out.
  const has = (...names: string[]) => names.every((n) => lower.includes(n));
  const preset = has("transaction date", "post date", "description", "category", "type", "amount")
    ? "Chase credit card"
    : has("details", "posting date", "description", "amount", "type", "balance")
      ? "Chase checking"
      : null;

  return {
    headers,
    preset,
    mapping: {
      date,
      description,
      amount,
      debit: amount === -1 ? debit : -1,
      credit: amount === -1 ? credit : -1,
      signMode: amount === -1 ? "debit-credit" : "negative-is-spending",
    },
  };
}

// Look for the header row in the first 10 rows (some files have a title first).
export function detectColumns(rows: string[][]): Detected | null {
  for (let i = 0; i < Math.min(10, rows.length); i++) {
    const found = detectInRow(rows[i]);
    if (found) return { headerRow: i, ...found };
  }
  return null;
}

// Anything that looks like a card/account number (9+ digits, allowing spaces
// or dashes) is reduced to its last 4 digits before it's ever saved.
export function redactNumbers(text: string): string {
  return text.replace(/\b(?:\d[ -]?){9,19}\b/g, (match) => `••${match.replace(/\D/g, "").slice(-4)}`);
}

// Only real calendar dates pass (no Feb 30, no month 13).
function validDate(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

// Accepts "2026-10-19", "10/19/2026", "10/19/26" and "Oct 19, 2026".
export function parseDate(value: string): string | null {
  const s = String(value ?? "").trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return validDate(+iso[1], +iso[2], +iso[3]);
  const us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (us) return validDate(us[3].length === 2 ? 2000 + +us[3] : +us[3], +us[1], +us[2]);
  // Written-out dates need a month name, so a bare number is never read as a date.
  if (!/[a-z]{3}/i.test(s)) return null;
  const t = new Date(s);
  return Number.isNaN(t.getTime()) ? null : validDate(t.getFullYear(), t.getMonth() + 1, t.getDate());
}

// "$1,234.56" → 1234.56 · "(12.00)" → -12 · "" → null
export function parseAmount(value: string): number | null {
  let s = String(value ?? "").trim();
  if (!s) return null;
  const negative = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s);
  s = s.replace(/[()$,\s-]/g, "");
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return Math.round((negative ? -n : n) * 100) / 100;
}

export function applyMapping(rows: string[][], headerRow: number, m: ColumnMapping) {
  const parsed: ImportRow[] = [];
  let skipped = 0;
  for (const row of rows.slice(headerRow + 1)) {
    if (row.every((c) => !String(c ?? "").trim())) continue;
    const date = parseDate(row[m.date]);
    const description = String(row[m.description] ?? "").trim();
    let amount: number | null;
    if (m.signMode === "debit-credit") {
      const out = parseAmount(row[m.debit]);
      const inn = parseAmount(row[m.credit]);
      amount = out ? -Math.abs(out) : inn ? Math.abs(inn) : null;
    } else {
      const a = parseAmount(row[m.amount]);
      amount = a === null ? null : m.signMode === "negative-is-spending" ? a : -a;
    }
    if (!date || !description || !amount) {
      skipped++;
      continue;
    }
    parsed.push({ date, description, amount });
  }
  return { parsed, skipped };
}
