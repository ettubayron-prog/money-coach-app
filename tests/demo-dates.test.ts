import { describe, expect, it } from "vitest";
import { openDemo, unpack, pack, MAX_SAVED } from "../demo/state";
import { addDays } from "../lib/dates";

// Month ends, a leap day, New Year and both clock changes.
const DAYS = ["2027-01-31", "2027-02-28", "2028-02-29", "2028-03-01", "2026-12-31", "2027-01-01", "2027-03-14", "2027-11-07"];

describe("sample data", () => {
  it.each(DAYS)("makes sense on %s", async (today) => {
    const { db } = await openDemo(today, "", () => true);
    const { transactions, paychecks, scheduled_payments, accounts, savings_goals } = db.tables;
    const real = (d: unknown) => expect(new Date(String(d)).toISOString().slice(0, 10)).toBe(d);

    expect(transactions.length).toBeGreaterThan(40);
    for (const t of transactions) {
      real(t.date);
      expect(String(t.date) <= today).toBe(true);
    }
    const pays = paychecks.map((p) => String(p.pay_date)).sort();
    const last = pays.at(-1)!;
    expect(new Date(last).getUTCDay()).toBe(5);
    expect(last < today && last >= addDays(today, -7)).toBe(true);
    for (const p of scheduled_payments) {
      real(p.next_due_date);
      expect(String(p.next_due_date) > today).toBe(true);
    }
    expect(scheduled_payments.find((p) => p.name === "Gym membership")?.next_due_date).toBe(addDays(today, 3));
    const card = accounts.find((a) => a.type === "credit")!;
    expect(String(card.last_statement_date) < today).toBe(true);
    for (const g of savings_goals) expect(String(g.target_date) > today).toBe(true);
  });
});

describe("a visitor's saved changes", () => {
  const today = "2027-01-31";

  it("come back on the next request, and reset the next day", async () => {
    let saved = "";
    const first = await openDemo(today, saved, (s) => ((saved = s), true));
    await first.client.from("savings_goals").insert({ name: "Test goal", target_amount: 10, target_date: "2027-06-01" });
    const again = await openDemo(today, saved, () => true);
    expect(again.db.tables.savings_goals.map((g) => g.name)).toContain("Test goal");
    const tomorrow = await openDemo("2027-02-01", saved, () => true);
    expect(tomorrow.db.tables.savings_goals.map((g) => g.name)).not.toContain("Test goal");
  });

  it("are refused, not lost, when storage is full", async () => {
    const { db, client } = await openDemo(today, "", () => false);
    const before = db.tables.savings_goals.length;
    const { error } = await client.from("savings_goals").insert({ name: "Too much", target_amount: 1, target_date: "2027-06-01" });
    expect(error?.message).toContain("demo is full");
    expect(db.tables.savings_goals).toHaveLength(before);
  });

  it.each(["garbage", "x".repeat(MAX_SAVED + 1), pack(today, [["i", "__proto__", []]]), pack(today, [["u", "accounts", null as never, {}]])])(
    "are ignored when damaged (%#)",
    async (text) => {
      const { db } = await openDemo(today, text, () => true);
      expect(db.tables.accounts).toHaveLength(2);
    }
  );

  it("can't blow up into a huge amount of memory", () => {
    const bomb = pack(today, [["i", "accounts", [{ id: "a", name: "x".repeat(3_000_000) }]]]);
    expect(unpack(bomb, today)).toEqual([]);
  });
});
