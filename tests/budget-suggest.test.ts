import { describe, expect, it } from "vitest";
import { overThreeMonths, suggestBudgets, type Past } from "../lib/budget-suggest";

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
