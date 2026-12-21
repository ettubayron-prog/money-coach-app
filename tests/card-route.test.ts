import { describe, expect, it } from "vitest";
import { beforeMovingOn, routeTo } from "../lib/card-route.ts";
import { CATALOG, bestForSpending, cardFit } from "../lib/card-catalog.ts";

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

describe("catalog", () => {
  it("is alphabetical, with unique ids and a dated https source on every card", () => {
    const names = CATALOG.map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(new Set(CATALOG.map((c) => c.id)).size).toBe(CATALOG.length);
    expect(CATALOG.every((c) => c.url.startsWith("https://") && /^\d{4}-\d{2}-\d{2}$/.test(c.verifiedOn))).toBe(true);
  });
  it("leaves out cards that stopped taking applications", () => {
    const ids = CATALOG.map((c) => c.id);
    for (const gone of ["chase-slate-edge", "amex-green", "citi-custom-cash"]) expect(ids).not.toContain(gone);
  });
  it("drops to the base rate past a yearly cap", () => {
    const card = CATALOG.find((c) => c.id === "amex-blue-cash-preferred")!;
    const fit = cardFit(card, { dining: 0, groceries: 7000, other: 0 }, new Map());
    expect(fit.pointsValue).toBe(370); // 6% of 6,000 plus 1% of 1,000
    expect(fit.net).toBe(275);
  });
});
