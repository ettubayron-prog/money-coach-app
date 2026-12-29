import { describe, expect, it } from "vitest";
import { hourNY, todayNY } from "../lib/dates";
import { crons } from "../vercel.json";

// Every moment Vercel may run a job in the week around a date (any minute of the scheduled hour).
function runs(path: string, from: string, minute: number) {
  const out: Date[] = [];
  for (let d = 0; d < 7; d++) {
    for (const c of crons.filter((c) => c.path === path)) {
      const [, hour, , , weekday] = c.schedule.split(" ");
      const at = new Date(Date.parse(from) + d * 86_400_000);
      at.setUTCHours(Number(hour), minute);
      if (weekday === "*" || at.getUTCDay() === Number(weekday)) out.push(at);
    }
  }
  return out;
}

// Weeks that hold each clock change (March 14 and November 7, 2027), and an ordinary one.
describe.each(["2027-03-11", "2027-11-04", "2027-07-01", "2027-12-30"])("week of %s", (from) => {
  it.each([0, 59])("sends alerts once a day at 8 am (minute %i)", (minute) => {
    const sent = runs("/api/cron/payment-alerts", `${from}T00:00:00Z`, minute).filter((t) => hourNY(t) === 8);
    expect(sent.map((t) => todayNY(t))).toHaveLength(7);
    expect(new Set(sent.map((t) => todayNY(t))).size).toBe(7);
  });
  it.each([0, 59])("sends one report, Sunday at 8 pm (minute %i)", (minute) => {
    const sent = runs("/api/cron/weekly-report", `${from}T00:00:00Z`, minute).filter((t) => hourNY(t) === 20);
    expect(sent).toHaveLength(1);
    expect(new Date(todayNY(sent[0])).getUTCDay()).toBe(0);
  });
});
