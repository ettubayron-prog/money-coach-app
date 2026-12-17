import { describe, expect, it } from "vitest";
import { billsDue, safeToSpend } from "../lib/budget.ts";

describe("safeToSpend", () => {
  it("lets the bank balance win when income says yes but cash says no", () => {
    expect(safeToSpend(392.12, 4.38, 0, 147.2)).toBe(-142.82);
  });
  it("never exceeds what is left in the month's budget", () => {
    expect(safeToSpend(100, 500, 50, 20)).toBe(100);
  });
  it("stays negative when cash is negative", () => {
    expect(safeToSpend(-30, 500, 0, 0)).toBe(-30);
  });
});

describe("billsDue", () => {
  it("merges scheduled payments with expected subscriptions and drops stale or far-off ones", () => {
    const bills = billsDue(
      "2026-12-10",
      "2026-12-27",
      [{ name: "Rent", amount: 50, next_due_date: "2026-12-01" }],
      [
        { merchant: "Gym", amount: 50.5, nextDate: "2026-12-12" }, // same as the scheduled one
        { merchant: "Apple", amount: 7, nextDate: "2026-12-11" },
        { merchant: "Old", amount: 3, nextDate: "2026-12-02" }, // too old to still be coming
        { merchant: "Later", amount: 9, nextDate: "2027-01-05" },
      ]
    );
    expect(bills.map((b) => b.name)).toEqual(["Rent", "Apple"]);
  });
});
