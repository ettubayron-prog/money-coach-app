import { describe, expect, it } from "vitest";
import { beforeMovingOn, routeTo } from "../lib/card-route.ts";
import { bestForSpending } from "../lib/card-catalog.ts";

describe("routeTo", () => {
  it("lists every stage up to the goal", () => {
    expect(routeTo(3)).toEqual([1, 2, 3]);
    expect(routeTo(1)).toEqual([1]);
  });
});

describe("beforeMovingOn", () => {
  it("marks each readiness check as ok, not ok or unknown", () => {
    const r = beforeMovingOn(1, { months: 6, score: 650, paidInFull: null, utilization: 0 });
    expect(r.map((x) => x.ok)).toEqual([true, false, null, true]);
  });
});

describe("bestForSpending", () => {
  const picks = bestForSpending({ dining: 2000, groceries: 800, other: 9000 }, new Map(), 1);
  it("only returns cards of the stage with a positive yearly net", () => {
    expect(picks.length).toBeGreaterThan(0);
    expect(picks.every((x) => x.card.stage === 1 && x.fit.net > 0)).toBe(true);
  });
  it("sorts best first", () => {
    expect(picks.every((x, i) => i === 0 || picks[i - 1].fit.net >= x.fit.net)).toBe(true);
  });
});
