import { describe, expect, it } from "vitest";
import { billsDue, safeToSpend, summarizeMonth } from "../lib/budget.ts";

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
      [{ name: "Rent", amount: 50, next_due_date: "2026-12-01" }, { name: "Gym membership", amount: 20, next_due_date: "2026-12-14" }],
      [
        { merchant: "Gym membership", amount: 20.5, nextDate: "2026-12-12" }, // same as the scheduled one
        { merchant: "Films", amount: 50, nextDate: "2026-12-13" }, // same price as the rent, different bill
        { merchant: "Apple", amount: 7, nextDate: "2026-12-11" },
        { merchant: "Old", amount: 3, nextDate: "2026-12-02" }, // too old to still be coming
        { merchant: "Later", amount: 9, nextDate: "2027-01-05" },
      ]
    );
    expect(bills.map((b) => b.name)).toEqual(["Rent", "Apple", "Films", "Gym membership"]);
  });
});

describe("summarizeMonth with splits", () => {
  it("counts each part in its own category and the purchase once in the total", () => {
    const s = summarizeMonth({
      ym: "2026-12",
      today: "2026-12-10",
      categories: [{ id: "food", name: "Food", monthly_budget: 100 }, { id: "home", name: "Home", monthly_budget: 100 }],
      transactions: [
        { id: "1", date: "2026-12-02", merchant: "Big Store", amount: 30, type: "expense", category_id: null, account_type: "credit",
          splits: [{ category_id: "food", amount: 20.5 }, { category_id: "home", amount: 9.5 }] },
      ],
    });
    expect(s.spent).toBe(30);
    expect(Object.fromEntries(s.rows.map((r) => [r.id, r.spent]))).toEqual({ food: 20.5, home: 9.5 });
  });
});
