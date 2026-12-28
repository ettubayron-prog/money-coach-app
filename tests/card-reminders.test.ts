import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CardRemindersCallout } from "../components/card-reminders-callout";

const card = { id: "card-1", type: "credit", statement_closing_day: 12, payment_due_day: 8 };
const render = (accounts: (typeof card | (Omit<typeof card, "statement_closing_day" | "payment_due_day"> & { statement_closing_day: number | null; payment_due_day: number | null }))[]) =>
  renderToStaticMarkup(createElement(CardRemindersCallout, { accounts }));

describe("card reminders callout", () => {
  it("shows for a card without its dates and links to its edit page", () => {
    for (const missing of [{ statement_closing_day: null }, { payment_due_day: null }]) {
      const html = render([{ ...card, ...missing }]);
      expect(html).toContain("Card reminders are off");
      expect(html).toContain('href="/accounts/card-1"');
    }
  });
  it("stays hidden for a card with both dates, and for bank accounts", () => {
    expect(render([card, { ...card, type: "checking", statement_closing_day: null, payment_due_day: null }])).toBe("");
  });
});
