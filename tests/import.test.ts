import { typeLabel } from "../lib/format.ts";
import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import Papa from "papaparse";
import { describe, expect, it } from "vitest";
import { classify } from "../lib/import/commit";
import { applyMapping, cellText, detectColumns, parseAmount, parseDate, redactNumbers } from "../lib/import/parse";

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
