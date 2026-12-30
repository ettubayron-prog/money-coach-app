import { describe, expect, it } from "vitest";
import { daysToCover, nextPaycheck, payHistory } from "../lib/next-steps";

const deposit = (date: string, amount = 300, original_description = "ACME PAYROLL") => ({ id: `${date}-${amount}`, date, amount, original_description });
const biweekly = [deposit("2026-12-18"), deposit("2026-12-04"), deposit("2026-11-20"), deposit("2026-11-06")];
const next = (logged: Parameters<typeof payHistory>[0], deposits: Parameters<typeof payHistory>[1]) => nextPaycheck(payHistory(logged, deposits), "2026-12-20");

describe("next payday from synced deposits", () => {
  it("finds a biweekly rhythm with nothing logged by hand", () => {
    expect(next([], biweekly)).toEqual({ date: "2027-01-01", amount: 300 });
  });
  it("counts a deposit that was also logged by hand once", () => {
    const logged = [{ pay_date: "2026-12-17", net_amount: 300, transaction_id: biweekly[0].id }];
    expect(payHistory(logged, biweekly)).toHaveLength(4);
    expect(next(logged, biweekly)?.date).toBe("2027-01-01");
  });
  it("shows no payday without a clear rhythm", () => {
    expect(next([], [deposit("2026-12-18"), deposit("2026-12-13"), deposit("2026-11-20"), deposit("2026-11-17")])).toBeNull();
    expect(next([], biweekly.slice(0, 2))).toBeNull(); // one gap isn't a rhythm
  });
});

describe("days the safe number has to last", () => {
  it("runs to payday when payday is after the month ends", () => {
    expect(daysToCover("2026-12-30", 2, "2027-01-08")).toBe(9); // Dec 30 to Jan 7
  });
  it("runs to the end of the month when payday comes sooner, or is unknown", () => {
    expect(daysToCover("2026-12-10", 22, "2026-12-18")).toBe(22);
    expect(daysToCover("2026-12-30", 2, null)).toBe(2);
  });
});
