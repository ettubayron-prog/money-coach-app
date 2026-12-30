// The hard cases of the money math. The rules and worked examples are in docs/money-math.md.
import { describe, expect, it, vi } from "vitest";
import { runPaymentAlerts } from "../lib/alerts";
import { billsDue, monthInfo, safeToSpend, summarizeMonth } from "../lib/budget";
import { overThreeMonths } from "../lib/budget-suggest";
import { cardStatus, payoff, utilization } from "../lib/card";
import { yearlyRewards } from "../lib/credit";
import { addDays, todayNY } from "../lib/dates";
import { formatMoney } from "../lib/format";
import { goalPlan } from "../lib/goals";
import { hashBatch } from "../lib/hash";
import { nextPaycheck } from "../lib/next-steps";
import { grossPay, isSamePaycheck, netPay, round2 } from "../lib/paycheck-math";
vi.mock("@/lib/bank-sync", () => ({ listConnections: async () => [] }));
import { findSubscriptions } from "../lib/recurring";
import { eventsBetween } from "../lib/schedule";

const tx = (amount: number, over = {}) => ({ id: "t", date: "2027-01-10", merchant: "Shop", amount, type: "expense", category_id: "c", account_type: "credit", ...over });
const food = [{ id: "c", name: "Food", monthly_budget: 100 }];

describe("safe to spend", () => {
  it("gives a refund on the card back to the budget", () => {
    const m = summarizeMonth({ ym: "2027-01", today: "2027-01-15", categories: food, transactions: [tx(60), tx(20, { type: "income" })] });
    expect(safeToSpend(m, 1000, 0, 0).safe).toBe(60);
  });
  it("is negative when cash can't cover the card and bills", () => {
    expect(safeToSpend({ budgetTotal: 100, spent: 0, refunds: 0 }, 50, 40, 25).safe).toBe(-15);
  });
  it("reads $0.00, never -$0.00, when cash exactly covers them", () => {
    const { safe } = safeToSpend({ budgetTotal: 0, spent: 0, refunds: 0 }, 0.3, 0.1, 0.2);
    expect(formatMoney(safe)).toBe("$0.00");
  });
  it("counts a bill due today, and an overdue one", () => {
    const bills = billsDue("2027-01-07", "2027-01-24", [
      { name: "Today", amount: 10, next_due_date: "2027-01-10" },
      { name: "Late", amount: 5, next_due_date: "2027-01-01" },
    ], []);
    expect(bills.map((b) => b.name)).toEqual(["Late", "Today"]);
  });
});

describe("budgets", () => {
  it("spending exactly the budget is not over it, however the cents add up", () => {
    const rows = ["2026-10", "2026-11", "2026-12"].flatMap((m) =>
      [0.1, 0.2].map((amount) => ({ date: `${m}-05`, merchant: "Shop", amount, type: "expense", category_id: "c", is_recurring: false })));
    expect(overThreeMonths([{ id: "c", monthly_budget: 0.3 }], rows, "2027-01-15")).toEqual([]);
  });
  it.each([["2027-02", 28], ["2028-02", 29], ["2027-04", 30], ["2027-12", 31]])("%s has %i days", (ym, days) => {
    expect(monthInfo(ym).days).toBe(days);
  });
});

describe("cards", () => {
  it("has no payoff to do on a zero balance", () => {
    expect(payoff(0, 25, 10)).toEqual({ months: 0, interest: 0 });
    expect(utilization(0, 500)).toEqual({ pct: 0, level: "good" });
  });
  it("at 0% APR, a small payment takes long but does pay it off", () => {
    expect(payoff(10_000, 0, 10)).toBe("over 50 years");
  });
  it("closes on the last day of a shorter month", () => {
    const card = { current_balance: 0, credit_limit: 500, statement_closing_day: 31, payment_due_day: 25, last_statement_balance: null, last_statement_date: null };
    expect(cardStatus(card, () => 0, "2027-02-01").nextClosing).toBe("2027-02-28");
    expect(cardStatus(card, () => 0, "2028-02-01").nextClosing).toBe("2028-02-29");
  });
});

describe("bills that repeat", () => {
  it("stay on the 31st after a short month", () => {
    const rent = { id: "r", name: "Rent", amount: 1, frequency: "monthly", next_due_date: "2027-01-31", account_id: null };
    expect(eventsBetween("2027-01-01", "2027-04-30", [rent], []).map((e) => e.date)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  });
});

describe("paychecks", () => {
  it("matches a deposit 3 days away and not 4", () => {
    const logged = { date: "2027-01-08", amount: 400 };
    expect(isSamePaycheck(logged, { date: "2027-01-11", amount: 400 })).toBe(true);
    expect(isSamePaycheck(logged, { date: "2027-01-12", amount: 400 })).toBe(false);
  });
  it("keeps to Fridays after one deposit lands on a Saturday", () => {
    const pays = ["2027-01-09", "2026-12-25", "2026-12-11", "2026-11-27"].map((pay_date) => ({ pay_date, net_amount: 400 }));
    expect(nextPaycheck(pays, "2027-01-10")?.date).toBe("2027-01-22");
  });
  it("rounds pay to the cent", () => {
    expect(grossPay(22.5, 20.05)).toBe(451.13);
    expect(netPay(451.13, 82).net).toBe(369.93);
    expect(round2(0.1 + 0.2)).toBe(0.3);
  });
});

describe("goals", () => {
  it("asks for enough per paycheck to actually reach the target", () => {
    const plan = goalPlan({ target_amount: 100, current_amount: 0, target_date: addDays("2027-01-01", 42), created_at: "2027-01-01" }, "2027-01-01");
    expect(plan.paychecksLeft).toBe(3);
    expect(plan.perPaycheck).toBe(33.34);
  });
});

describe("rewards, repeats and clocks", () => {
  it("takes the fee off a year of rewards", () => {
    const card = { name: "Card", annual_fee: 10, base_rate: 1, rates: [{ category_id: "c", rate: 3 }] };
    expect(yearlyRewards(card, new Map([["c", 100], [null, 50]]))).toMatchObject({ back: 42, net: 32 });
  });
  it("keeps two equal purchases on the same day apart", () => {
    const one = { accountId: "a", date: "2027-01-10", amount: 3, type: "expense", description: "COFFEE" };
    const [a, b] = hashBatch([one, { ...one }]);
    expect(a.unique_hash).not.toBe(b.unique_hash);
  });
  it("finds a monthly charge through the spring clock change", () => {
    const charges = ["2027-01-14", "2027-02-14", "2027-03-14"].map((date) => ({ date, merchant: "Spotify", amount: 12.99, description: "SPOTIFY" }));
    expect(findSubscriptions(charges, "2027-03-20")[0]).toMatchObject({ cadence: "monthly", nextDate: "2027-04-13" });
  });
  it.each([["2027-03-14T04:59:00Z", "2027-03-13"], ["2027-03-14T05:00:00Z", "2027-03-14"], ["2027-11-07T03:59:00Z", "2027-11-06"], ["2027-11-07T04:00:00Z", "2027-11-07"]])(
    "%s is %s in New York",
    (instant, day) => expect(todayNY(new Date(instant))).toBe(day)
  );
});

describe("daily email", () => {
  it("doesn't say you're short when cash exactly covers what's coming", async () => {
    const rows: Record<string, object[]> = {
      accounts: [
        { id: "a", name: "Checking", type: "checking", current_balance: 0.3 },
        { id: "c", name: "Card", type: "credit", current_balance: 0.1, statement_closing_day: null, payment_due_day: null, last_statement_balance: null, last_statement_date: null, credit_limit: null },
      ],
      scheduled_payments: [{ id: "p", name: "Phone", amount: 0.2, frequency: "once", next_due_date: "2027-01-12", account_id: null }],
    };
    const db = { from: (table: string) => fakeQuery(rows[table] ?? []) };
    const result = await runPaymentAlerts(db as never, "user", "me@example.test", "2027-01-10", { dryRun: true });
    expect(result.email?.text ?? "").not.toContain("Not enough");
  });
});

function fakeQuery(data: object[]): object {
  return new Proxy({}, { get: (_, method) => (method === "then" ? (done: (r: object) => void) => done({ data, error: null }) : () => fakeQuery(data)) });
}
