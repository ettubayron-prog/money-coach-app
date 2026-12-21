import { describe, expect, it } from "vitest";
import { planSync } from "../lib/plaid-sync";

const tx = (transaction_id: string, amount: number, date = "2026-12-02") => ({
  transaction_id, amount, date, account_id: "bank-1", name: "CORNER CAFE", merchant_name: null, pending: false,
});
const map = { "bank-1": { account_id: "acct", from: "2026-11-30" } };
const none = new Set<string>();

describe("planSync", () => {
  it("turns a $20 to $24 change and a removal into an update and a delete", () => {
    const plan = planSync({ added: [], modified: [tx("a", 24)], removed: [{ transaction_id: "b" }] }, map, new Set(["a", "b"]));
    expect(plan.modify.map((t) => [t.transaction_id, t.amount])).toEqual([["a", 24]]);
    expect(plan.remove).toEqual(["b"]);
    expect(plan.add.size).toBe(0);
  });
  it("adds new ones with the bank id, as money out", () => {
    const plan = planSync({ added: [tx("a", 20)], modified: [], removed: [] }, map, none);
    expect(plan.add.get("acct")).toEqual([{ date: "2026-12-02", description: "CORNER CAFE", amount: -20, plaid_transaction_id: "a" }]);
  });
  it("updates instead of adding when the bank sends a saved one again", () => {
    const plan = planSync({ added: [tx("a", 24)], modified: [], removed: [] }, map, new Set(["a"]));
    expect(plan.add.size).toBe(0);
    expect(plan.modify).toHaveLength(1);
  });
  it("skips pending, old and unknown-change rows", () => {
    const plan = planSync({ added: [{ ...tx("p", 5), pending: true }, tx("old", 5, "2026-11-30")], modified: [tx("never-saved", 9)], removed: [] }, map, none);
    expect(plan.skipped).toBe(2);
    expect(plan.add.size + plan.modify.length).toBe(0);
  });
});
