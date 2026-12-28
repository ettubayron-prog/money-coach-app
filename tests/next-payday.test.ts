import { describe, expect, it } from "vitest";
import { nextPaycheck, payHistory } from "../lib/next-steps";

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
  it("leaves DailyPay advances out", () => {
    const advances = ["2026-12-15", "2026-12-11", "2026-11-27"].map((d) => deposit(d, 40, "DAILYPAY TRANSFER"));
    expect(next([], [...advances, ...biweekly].sort((a, b) => b.date.localeCompare(a.date)))).toEqual({ date: "2027-01-01", amount: 300 });
  });
  it("shows no payday without a clear rhythm", () => {
    expect(next([], [deposit("2026-12-18"), deposit("2026-12-13"), deposit("2026-11-20"), deposit("2026-11-17")])).toBeNull();
    expect(next([], biweekly.slice(0, 2))).toBeNull(); // one gap isn't a rhythm
  });
});
