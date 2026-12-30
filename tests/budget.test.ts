import { describe, expect, it } from "vitest";
import { billsDue, cutBackCategory, isWellOver, safeToSpend, summarizeMonth, topStore, type CategoryRow } from "../lib/budget.ts";

describe("safeToSpend", () => {
  const month = (budgetTotal: number, spent = 0, refunds = 0) => ({ budgetTotal, spent, refunds });

  it("is short only when the card and bills are above the cash", () => {
    expect(safeToSpend(month(500), 4.38, 0, 147.2)).toEqual({ safe: -142.82, available: -142.82, budgetLeft: 500 });
  });
  it("never exceeds what is left in the budgets", () => {
    expect(safeToSpend(month(300, 220, 20), 500, 50, 20).safe).toBe(100);
  });
  it("shows 0, not short, when the budget is used up and there is cash", () => {
    expect(safeToSpend(month(300, 340), 500, 50, 20)).toEqual({ safe: 0, available: 430, budgetLeft: 0 });
  });
  it("uses the cash when no budget is set", () => {
    expect(safeToSpend(month(0, 80), 500, 50, 20)).toEqual({ safe: 430, available: 430, budgetLeft: null });
  });
  it("is not short on the 1st with no income yet", () => {
    const s = summarizeMonth({
      ym: "2027-01",
      today: "2027-01-01",
      categories: [{ id: "food", name: "Food", monthly_budget: 200 }],
      transactions: [{ id: "1", date: "2027-01-01", merchant: "Lunch", amount: 12, type: "expense", category_id: "food", account_type: "checking" }],
    });
    expect(s.left).toBe(-12); // income minus spending, what Home shows without a cash account
    expect(safeToSpend(s, 900, 100, 50).safe).toBe(188);
    expect(safeToSpend({ ...s, budgetTotal: 0 }, 900, 100, 50).safe).toBe(750);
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

describe("cutBackCategory", () => {
  const row = (name: string, budget: number, spent: number, id: string | null = name) =>
    ({ id, name, budget, spent, left: budget - spent }) as CategoryRow;

  it("picks the flexible category furthest over in dollars", () => {
    expect(cutBackCategory([row("Fun", 20, 35), row("Eating out", 100, 140)])?.name).toBe("Eating out");
  });
  it("never picks a bill, a card payment or unsorted spending", () => {
    const rows = [row("Phone", 40, 90), row("Credit card payment", 50, 300), row("Rent", 500, 900), row("Not sorted yet", 0, 80, null), row("Fun", 60, 65)];
    expect(cutBackCategory(rows)?.name).toBe("Fun");
  });
  it("says nothing when no flexible category is over", () => {
    expect(cutBackCategory([row("School", 50, 200), row("Fun", 60, 60)])).toBeNull();
  });
});

describe("isWellOver", () => {
  it("turns strong only past 20% over budget", () => {
    expect(isWellOver({ budget: 100, spent: 120 })).toBe(false);
    expect(isWellOver({ budget: 100, spent: 120.01 })).toBe(true);
    expect(isWellOver({ budget: 100, spent: 101 })).toBe(false);
    expect(isWellOver({ budget: 0, spent: 50 })).toBe(false);
  });
});

describe("topStore", () => {
  const tx = (merchant: string, amount: number, category_id = "other") =>
    ({ id: `${merchant}-${amount}`, date: "2027-01-05", merchant, amount, type: "expense", category_id, account_type: "checking" });

  it("adds up each store and never names a payment to a person", () => {
    const txs = [tx("Zelle", 300), tx("Venmo", 200), tx("Cash App Jane", 150), tx("Corner Deli", 30), tx("Corner Deli", 25), tx("Book Nook", 40), tx("Big Shop", 500, "food")];
    expect(topStore(txs, "other")).toEqual({ merchant: "Corner Deli", total: 55 });
  });
  it("is empty when only payments to people are left", () => {
    expect(topStore([tx("Zelle", 300), tx("Venmo", 20)], "other")).toBeNull();
  });
});
