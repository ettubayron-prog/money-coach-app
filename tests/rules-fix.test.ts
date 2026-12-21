import { describe, expect, it } from "vitest";
import { planRuleFix } from "../lib/rules-fix.ts";

const rule = (id: string, text_pattern: string, category_id: string, updated_at: string) => ({ id, text_pattern, category_id, updated_at });
const tx = (id: string, date: string, merchant: string, original_description: string, category_id: string | null) => ({
  id, date, merchant, original_description, category_id, needs_review: false,
});

describe("planRuleFix", () => {
  const rules = [
    rule("1", "uber", "transport", "2026-11-01"),
    rule("2", "app.examplewash.com", "other", "2026-11-01"),
    rule("3", "app.examplewash.com ••", "laundry", "2026-11-05"),
  ];
  it("deletes rules for big stores, keeps per-person Zelle rules", () => {
    const stores = [rule("t", "target", "other", "2026-11-01"), rule("z", "zelle:sam", "other", "2026-11-01")];
    expect(planRuleFix(stores, [], "2026-12").deleteRules.map((r) => r.id)).toEqual(["t"]);
  });
  const plan = planRuleFix(
    rules,
    [
      tx("eats", "2026-12-03", "Uber Eats", "UBER *EATS HELP.UBER.COM CA", "transport"),
      tx("ride", "2026-12-04", "Uber", "UBER *TRIP HELP.UBER.COM", "transport"),
      tx("old", "2026-11-03", "Uber Eats", "UBER *EATS HELP.UBER.COM CA", "transport"),
      tx("byHand", "2026-12-05", "Uber Eats", "UBER *EATS HELP.UBER.COM CA", "eating"),
      tx("wash", "2026-11-09", "App.examplewash.com ••", "APP.EXAMPLEWASH.COM ••4321", "other"),
    ],
    "2026-12"
  );

  it("keeps the newest of two rules for one merchant", () => {
    expect(plan.deleteRules.map((r) => r.id)).toEqual(["2"]);
    expect(plan.renameRules).toEqual([{ id: "3", from: "app.examplewash.com ••", to: "app.examplewash.com" }]);
  });
  it("re-sorts only this month's rule-sorted purchases that now match differently", () => {
    expect(plan.updates.find((u) => u.id === "eats")).toMatchObject({ category_id: null, needs_review: true });
    expect(plan.updates.map((u) => u.id)).toEqual(["eats", "wash"]);
  });
  it("renames old merchants without touching their category outside the month", () => {
    expect(plan.updates.find((u) => u.id === "wash")).toMatchObject({ merchant: "App.examplewash.com", category_id: "other" });
  });
});
