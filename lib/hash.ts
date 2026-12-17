import { createHash } from "node:crypto";

// Duplicate detection. A transaction's "base" is account + date + amount +
// type + description. The occurrence number (1st, 2nd, …) lets two real
// identical purchases on the same day both be kept, while re-uploading the
// same file produces the same hashes and gets dropped as duplicates.

export type HashInput = {
  accountId: string;
  date: string;
  amount: number;
  type: string;
  description: string;
};

export function normalizeDescription(description: string): string {
  return description.toUpperCase().replace(/\s+/g, " ").trim();
}

export function hashBase(t: HashInput): string {
  return [t.accountId, t.date, t.amount.toFixed(2), t.type, normalizeDescription(t.description)].join("|");
}

export function uniqueHash(base: string, occurrence: number): string {
  return createHash("sha256").update(`${base}|${occurrence}`).digest("hex");
}

// For a batch (one imported file): number repeats within the batch 1, 2, 3…
export function hashBatch<T extends HashInput>(rows: T[]): (T & { unique_hash: string })[] {
  const seen = new Map<string, number>();
  return rows.map((row) => {
    const base = hashBase(row);
    const occurrence = (seen.get(base) ?? 0) + 1;
    seen.set(base, occurrence);
    return { ...row, unique_hash: uniqueHash(base, occurrence) };
  });
}
