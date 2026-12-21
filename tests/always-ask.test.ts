import { expect, test } from "vitest";
import { asksAlways, matchRule } from "../lib/rules";

const rules = [
  { text_pattern: "corner shop", category_id: null },
  { text_pattern: "shop", category_id: "food" },
];

test("an always-ask rule blocks every rule for that merchant", () => {
  expect(matchRule(rules, "Corner Shop", "")).toBeUndefined();
  expect(asksAlways(rules, "Corner Shop", "")).toBe(true);
  expect(matchRule(rules, "Bike Shop", "")?.category_id).toBe("food");
  expect(asksAlways(rules, "Bike Shop", "")).toBe(false);
  expect(asksAlways([], "Target", "")).toBe(true);
});
