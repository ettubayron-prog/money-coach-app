import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import { askForJson, MODEL_MAIN } from "@/lib/ai/claude";
import { parseDate, redactNumbers, type ImportRow } from "./parse";

const StatementSchema = z.object({
  account_last4: z.string().nullable().describe("Last 4 digits of the card/account number, or null"),
  statement_closing_date: z.string().nullable().describe("YYYY-MM-DD, or null if not a credit card statement"),
  statement_balance: z.number().nullable().describe("New balance / statement balance owed, or null"),
  transactions: z.array(
    z.object({
      date: z.string().describe("YYYY-MM-DD"),
      description: z.string(),
      amount: z.number().describe("Always a positive number"),
      direction: z.enum(["out", "in"]).describe("out = purchase, fee, interest, withdrawal; in = payment received, refund, deposit"),
    })
  ),
});

const INSTRUCTIONS = `Read the attached bank or credit card statement and extract every individual transaction.
- Use YYYY-MM-DD dates. Statements often print only month/day: take the year from the statement period (a January transaction on a statement that closes in early January may belong to December of the year before).
- Skip summary lines, subtotals, running balances, rewards summaries and interest-rate tables.
- Copy each description as printed, but replace any long card or account number with only its last 4 digits.
- For the account number, return only the last 4 digits.`;

export async function extractStatement(supabase: SupabaseClient<Database>, storagePath: string) {
  const { data: file, error } = await supabase.storage.from("statements").download(storagePath);
  if (error) throw new Error(`Couldn't open the uploaded PDF: ${error.message}`);
  const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");

  const result = await askForJson({
    supabase,
    feature: "pdf_import",
    model: MODEL_MAIN,
    instructions: INSTRUCTIONS,
    content: [
      { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64 } },
      { type: "text", text: "Extract the transactions from this statement." },
    ],
    schema: StatementSchema,
    effort: "medium",
    maxTokens: 16000,
  });

  const rows: ImportRow[] = [];
  for (const t of result.transactions) {
    const date = parseDate(t.date);
    if (!date || !(t.amount > 0)) continue;
    rows.push({ date, description: redactNumbers(t.description).trim(), amount: t.direction === "out" ? -t.amount : t.amount });
  }

  const last4 = result.account_last4?.replace(/\D/g, "").slice(-4);
  return {
    rows,
    last4: last4 && last4.length === 4 ? last4 : null,
    closingDate: result.statement_closing_date ? parseDate(result.statement_closing_date) : null,
    statementBalance: result.statement_balance,
  };
}
