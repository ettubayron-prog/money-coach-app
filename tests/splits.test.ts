import { describe, expect, it } from "vitest";
import { splitRemainder } from "../lib/splits";

describe("splitRemainder", () => {
  it("is exactly zero when the parts add up", () => {
    expect(splitRemainder(0.3, [{ amount: 0.1 }, { amount: 0.2 }])).toBe(0);
  });
  it("says what is left or over", () => {
    expect(splitRemainder(20, [{ amount: 12.5 }])).toBe(7.5);
    expect(splitRemainder(20, [{ amount: 21 }])).toBe(-1);
  });
});
