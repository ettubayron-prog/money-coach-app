import { describe, expect, it } from "vitest";
import { daysToCover, homeSteps, nextPaycheck, payHistory } from "../lib/next-steps";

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

describe("DailyPay deposits that name the employer", () => {
  const thursdays = ["2026-12-24", "2026-12-10", "2026-11-26", "2026-11-12", "2026-10-29", "2026-10-15", "2026-10-01"];
  const paydays = thursdays.map((d, i) => deposit(d, 90 + i * 37, "DAILYPAY TARGET 0000"));
  const advances = [
    deposit("2026-12-18", 41, "DAILYPAY DAILY PAYM 0000"),
    deposit("2026-12-15", 23, "DAILYPAY CARD 0000"),
    deposit("2026-12-02", 57, "REAL TIME PAYMENT FROM DAILYPAY"),
    deposit("2026-11-20", 35, "DAILYPAY DAILY PAYM 0000"),
  ];
  const history = payHistory([], [...paydays, ...advances]);

  it("are the paydays: next Thursday, with no amount", () => {
    expect(history.map((p) => p.pay_date)).toEqual(thursdays);
    expect(nextPaycheck(history, "2026-12-28")).toEqual({ date: "2027-01-07", amount: null });
  });
  it("never claim to cover a gap, even when one was also logged by hand", () => {
    const logged = [{ pay_date: "2026-12-24", net_amount: 90, transaction_id: paydays[0].id }];
    for (const paychecks of [history, payHistory(logged, paydays)]) {
      expect(homeSteps({ today: "2026-12-28", safe: -50, atRisk: false, paychecks, cards: [] })).toEqual([]);
    }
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
