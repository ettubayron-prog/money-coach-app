import { describe, expect, it } from "vitest";
import { overThreeMonths, splitOverBudget, suggestBudgets, type Past } from "../lib/budget-suggest";

const tx = (date: string, category_id: string, amount: number, extra: Partial<Past> = {}): Past => ({
  date, category_id, amount, merchant: "Shop", type: "expense", is_recurring: false, ...extra,
});
const today = "2026-12-20";

describe("suggestBudgets", () => {
  it("takes the median of the last 3 full months, ignoring the current one", () => {
    const txs = [tx("2026-09-02", "food", 100), tx("2026-10-02", "food", 300), tx("2026-11-02", "food", 120), tx("2026-12-02", "food", 999)];
    expect(suggestBudgets(txs, today)).toEqual({ food: 120 });
  });
  it("skips months with no data instead of counting $0", () => {
    expect(suggestBudgets([tx("2026-10-02", "food", 100), tx("2026-11-02", "food", 200)], today)).toEqual({ food: 150 });
  });
  it("counts $0 for a month in use where the category had nothing", () => {
    const txs = [tx("2026-09-02", "food", 10), tx("2026-10-02", "food", 10), tx("2026-11-02", "school", 200)];
    expect(suggestBudgets(txs, today).school).toBeUndefined();
  });
  it("uses each bill's latest month, rounded up to $5", () => {
    const bill = (date: string, amount: number, merchant: string) => tx(date, "subs", amount, { merchant, is_recurring: true });
    const txs = [bill("2026-10-05", 10, "Tunes"), bill("2026-11-05", 11.99, "Tunes"), bill("2026-11-09", 8, "Films")];
    expect(suggestBudgets(txs, today)).toEqual({ subs: 20 });
  });
  const bill = (date: string, amount: number, merchant = "Telco") => tx(date, "phone", amount, { merchant, is_recurring: true });
  const before = ["2026-09-05", "2026-10-05", "2026-11-05"].map((d) => bill(d, 40));
  it("uses a bill's new price as soon as it posts this month", () => {
    expect(suggestBudgets([...before, bill("2026-12-05", 55)], today)).toEqual({ phone: 55 });
  });
  it("keeps last month's for a bill that hasn't posted yet", () => {
    const two = [...before, bill("2026-11-09", 10, "Cloud")];
    expect(suggestBudgets([...two, bill("2026-12-05", 55)], today)).toEqual({ phone: 65 });
  });
  it("doesn't lower a weekly charge because the month is half posted", () => {
    const weekly = [1, 8, 15, 22].map((d) => bill(`2026-11-${String(d).padStart(2, "0")}`, 34));
    expect(suggestBudgets([...weekly, bill("2026-12-01", 34)], today)).toEqual({ phone: 140 });
  });
  it("adds up a weekly charge over its latest month", () => {
    const txs = [1, 8, 15, 22].map((d) => tx(`2026-11-${String(d).padStart(2, "0")}`, "transit", 34, { merchant: "Transit", is_recurring: true }));
    expect(suggestBudgets(txs, today)).toEqual({ transit: 140 });
  });
});

describe("overThreeMonths", () => {
  const categories = [{ id: "food", monthly_budget: 100 }];
  const three = [tx("2026-09-02", "food", 101), tx("2026-10-02", "food", 101), tx("2026-11-02", "food", 101)];
  it("needs all 3 months over", () => {
    expect(overThreeMonths(categories, three, today)).toHaveLength(1);
    expect(overThreeMonths(categories, three.slice(1), today)).toHaveLength(0);
  });
});

describe("splitOverBudget", () => {
  const months = ["2026-09-05", "2026-10-05", "2026-11-05"];
  const bill = months.map((d) => tx(d, "phone", 45, { merchant: "Telco", is_recurring: true }));
  const flexible = months.map((d) => tx(d, "food", 130));
  const categories = [{ id: "phone", name: "Phone", monthly_budget: 30 }, { id: "food", name: "Food", monthly_budget: 100 }];
  const ids = (txs: Past[]) => {
    const { bills, others } = splitOverBudget(categories, txs, today);
    return { bills: bills.map((c) => [c.name, c.suggested]), others: others.map((c) => c.name) };
  };

  it("offers the suggested amount for a bill category", () => {
    expect(ids(bill)).toEqual({ bills: [["Phone", 45]], others: [] });
  });
  it("leaves a flexible category as it was", () => {
    expect(ids(flexible)).toEqual({ bills: [], others: ["Food"] });
  });
  it("separates the two", () => {
    expect(ids([...bill, ...flexible])).toEqual({ bills: [["Phone", 45]], others: ["Food"] });
  });
  it("doesn't call it the bill when the budget already covers the bill and extras push it over", () => {
    const extras = months.map((d) => tx(d, "phone", 10));
    expect(splitOverBudget([{ id: "phone", name: "Phone", monthly_budget: 50 }], [...bill, ...extras], today).bills).toEqual([]);
  });
});
