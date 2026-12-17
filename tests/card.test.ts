import { describe, expect, it } from "vitest";
import { payoff } from "../lib/card.ts";

describe("payoff", () => {
  it("pays off with no interest at 0% APR", () => {
    expect(payoff(100, 0, 25)).toEqual({ months: 4, interest: 0 });
  });
  it("adds up interest month by month", () => {
    expect(payoff(100, 24, 60)).toEqual({ months: 2, interest: 2.84 }); // 2.00 then 0.84
  });
  it("returns null when the payment only covers interest", () => {
    expect(payoff(1000, 30, 25)).toBeNull();
  });
});
