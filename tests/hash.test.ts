import { describe, expect, it } from "vitest";
import { hashBatch } from "../lib/hash";

const row = { accountId: "a", date: "2026-12-01", amount: 3, type: "expense", description: "Corner  cafe" };
const hashes = (rows: (typeof row)[]) => hashBatch(rows).map((r) => r.unique_hash);

describe("hashBatch", () => {
  it("gives the same file the same hashes twice", () => {
    expect(hashes([row, row])).toEqual(hashes([row, row]));
  });
  it("keeps two identical purchases on the same day", () => {
    expect(new Set(hashes([row, row])).size).toBe(2);
  });
  it("ignores spacing and capitals in the description", () => {
    expect(hashes([{ ...row, description: "CORNER  CAFE" }])).toEqual(hashes([row]));
  });
});
