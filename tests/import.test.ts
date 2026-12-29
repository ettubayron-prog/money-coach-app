import { typeLabel } from "../lib/format.ts";
import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import Papa from "papaparse";
import { describe, expect, it, vi } from "vitest";
import { classify } from "../lib/import/commit";
import { extractStatement } from "../lib/import/pdf";
import { applyMapping, cellText, detectColumns, parseAmount, parseDate, redactNumbers } from "../lib/import/parse";

// The real Claude call costs money, so the PDF test stands in its answer.
vi.mock("../lib/ai/claude", () => ({
  MODEL_MAIN: "test",
  askForJson: async () => ({
    account_last4: "1234", statement_closing_date: "2026-10-20", statement_balance: 12.5,
    transactions: [{ date: "2026-10-19", description: "CORNER CAFE", amount: 4.5, direction: "out" }],
  }),
}));

const read = (rows: string[][]) => {
  const d = detectColumns(rows)!;
  return { preset: d.preset, ...applyMapping(rows, d.headerRow, d.mapping) };
};
const csv = (name: string) => read(Papa.parse<string[]>(readFileSync(`samples/${name}`, "utf8"), { skipEmptyLines: true }).data);

describe("sample files", () => {
  it("reads the Chase checking export", () => {
    const r = csv("chase-checking-sample.csv");
    expect(r.preset).toBe("Chase checking");
    expect(r.skipped).toBe(0);
    expect(r.parsed[0]).toMatchObject({ date: "2026-10-20", amount: -286.4 });
    expect(r.parsed.map(classify).slice(0, 3)).toEqual(["transfer", "income", "expense"]);
  });
  it("reads the Chase credit card export", () => {
    const r = csv("chase-credit-card-sample.csv");
    expect(r.preset).toBe("Chase credit card");
    expect(r.skipped).toBe(0);
    expect(r.parsed[0]).toEqual({ date: "2026-10-19", description: "STARBUCKS STORE 08812", amount: -6.45 });
  });
  it("reads the Excel sheet", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile("samples/card-spending-sample.xlsx");
    const rows: string[][] = [];
    wb.worksheets[0].eachRow((row) =>
      rows.push((row.values as unknown[]).slice(1).map(cellText))
    );
    const r = read(rows);
    expect(r.parsed.map((p) => p.amount)).toEqual([-12.85, -41.3, -34, 19.9]); // one is a formula
    expect(r.parsed[1].description).toBe("TRADER JOE S #540 NEW YORK NY"); // rich text
    expect(r.skipped).toBe(0);
  });
});

describe("PDF statement", () => {
  it("turns the downloaded file into import rows", async () => {
    const storage = { from: () => ({ download: async () => ({ data: new Blob(["%PDF-1.4"]), error: null }) }) };
    const r = await extractStatement({ storage } as never, "user/statement.pdf");
    expect(r).toMatchObject({ last4: "1234", closingDate: "2026-10-20", statementBalance: 12.5 });
    expect(r.rows).toEqual([{ date: "2026-10-19", description: "CORNER CAFE", amount: -4.5 }]);
  });
});

// Data bars are where exceljs calls the overridden uuid. The overridden unzipper is only used by
// the streaming reader, which the app doesn't call and which already fails at random in exceljs 4.4.0.
describe("exceljs overrides", () => {
  it("writes and reads back a data bar", async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("s").addConditionalFormatting({
      ref: "A1:A2",
      rules: [{ type: "dataBar", priority: 1, cfvo: [{ type: "min" }, { type: "max" }] } as never],
    });
    const back = new ExcelJS.Workbook();
    await back.xlsx.load(await wb.xlsx.writeBuffer());
    expect((back.worksheets[0] as unknown as { conditionalFormattings: unknown[] }).conditionalFormattings).toHaveLength(1);
  });
});

describe("parse", () => {
  it("reads separate debit and credit columns", () => {
    const r = read([["Date", "Description", "Debit", "Credit"], ["1/5/26", "Cafe", "4.50", ""], ["1/6/26", "Refund", "", "$1,200.00"]]);
    expect(r.parsed.map((p) => p.amount)).toEqual([-4.5, 1200]);
  });
  it("only accepts real dates and amounts", () => {
    expect([parseDate("2026-02-30"), parseDate("13/01/2026"), parseDate("5")]).toEqual([null, null, null]);
    expect(parseDate("Oct 19, 2026")).toBe("2026-10-19");
    expect([parseAmount("(12.00)"), parseAmount(""), parseAmount("abc")]).toEqual([-12, null, null]);
  });
  it("cuts card and account numbers to 4 digits, leaving short numbers", () => {
    expect(redactNumbers("STORE 08812 CARD 4111 1111 1111 1234")).toBe("STORE 08812 CARD ••1234");
  });
});

describe("typeLabel", () => {
  it("calls money back on a credit card a refund, and leaves the rest alone", () => {
    expect(typeLabel("income", "credit")).toBe("refund");
    expect(typeLabel("income", "checking")).toBe("income");
    expect(typeLabel("expense", "credit")).toBe("expense");
    expect(typeLabel("transfer", "credit")).toBe("transfer");
  });
});
