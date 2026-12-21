import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { accountName } from "../lib/account-name";
import { parseFilters } from "../lib/activity";
import { checkCronSecret } from "../lib/cron";
import { homeSteps, nextPaycheck } from "../lib/next-steps";

describe("checkCronSecret", () => {
  const ask = (authorization?: string) => checkCronSecret(new NextRequest("http://localhost/x", { headers: authorization ? { authorization } : {} }));
  it("lets only the right secret through", () => {
    process.env.CRON_SECRET = "s3cret";
    expect(ask("Bearer s3cret")).toBeNull();
    expect(ask("Bearer wrong!")?.status).toBe(401);
    expect(ask("Bearer a-much-longer-guess")?.status).toBe(401);
    expect(ask()?.status).toBe(401);
    delete process.env.CRON_SECRET;
    expect(ask("Bearer undefined")?.status).toBe(500);
  });
});

describe("accountName", () => {
  it("doesn't repeat the bank and calms capitals", () => {
    expect(accountName("Chase", "CHASE TOTAL CHECKING")).toBe("Chase Total Checking");
    expect(accountName("Fidelity", "HSA savings")).toBe("Fidelity HSA Savings");
  });
});

// Fridays, newest first.
const paychecks = [
  { pay_date: "2026-12-18", net_amount: 300 },
  { pay_date: "2026-12-04", net_amount: 320 },
  { pay_date: "2026-11-20", net_amount: 280 },
  { pay_date: "2026-11-06", net_amount: 500 },
];

describe("next steps", () => {
  it("predicts the next payday from the last four", () => {
    expect(nextPaycheck(paychecks, "2026-12-20")).toEqual({ date: "2027-01-01", amount: 310 });
    expect(nextPaycheck(paychecks, "2027-03-01")).toBeNull();
  });
  const card = { name: "Chase card", current_balance: 400, credit_limit: 1000, nextClosing: "2026-12-24" };
  it("says how much to pay to report under 30%", () => {
    const steps = homeSteps({ today: "2026-12-20", safe: -50, atRisk: false, paychecks, cards: [card] });
    expect(steps).toHaveLength(2);
    expect(steps[1]).toContain("$110.00");
  });
  it("stays quiet when nothing is wrong, or the card closes later", () => {
    expect(homeSteps({ today: "2026-12-20", safe: 10, atRisk: false, paychecks, cards: [card] })).toEqual([]);
    expect(homeSteps({ today: "2026-12-10", safe: 10, atRisk: true, paychecks, cards: [card] })).toEqual([]);
  });
});

describe("parseFilters", () => {
  it("drops anything that isn't a month, an id or a cursor", () => {
    const f = parseFilters({ month: "2026-1", account: "x),id.gt.0", before: "2026-12-01_nope" });
    expect([f.month, f.account, f.before]).toEqual(["", "", null]);
    expect(parseFilters({ month: "2026-12" }).range).toEqual({ from: "2026-12-01", to: "2027-01-01" });
  });
});
