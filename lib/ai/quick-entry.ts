import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import { askForJson, MODEL_FAST } from "./claude";

const QuickEntrySchema = z.object({
  kind: z.enum(["expense", "income", "paycheck", "unclear"]),
  amount: z.number().nullable().describe("Dollar amount for expense/income; null for paychecks given in hours"),
  description: z.string().nullable().describe("Short merchant or description, e.g. 'Chipotle'"),
  account: z.enum(["credit", "checking", "savings", "cash", "unspecified"]),
  category: z.string().nullable().describe("Exactly one name from the category list, or null"),
  confidence: z.enum(["high", "low"]).describe("How sure you are about the category"),
  hours: z.number().nullable().describe("Hours worked, for paychecks"),
  net_pay: z.number().nullable().describe("Take-home dollars, only if the user said it"),
  date: z.string().nullable().describe("YYYY-MM-DD if the user mentioned a day (e.g. 'yesterday'), else null"),
  question: z.string().nullable().describe("If kind is 'unclear', one short question to ask the user"),
});
export type QuickEntry = z.infer<typeof QuickEntrySchema>;

export async function interpretQuickEntry(
  supabase: SupabaseClient<Database>,
  text: string,
  ctx: { today: string; categories: string[] }
): Promise<QuickEntry> {
  return askForJson({
    supabase,
    feature: "quick_entry",
    model: MODEL_FAST,
    effort: "low",
    // Thinking counts toward this limit, so leave room beyond the tiny answer.
    maxTokens: 4000,
    instructions: `Turn one short line the user typed into a structured entry.
Today is ${ctx.today} (America/New_York).
Categories: ${ctx.categories.join("; ")}.
- "12 chipotle credit" → expense, 12, Chipotle, account credit, category Eating out.
- "groceries 34.50 debit" → expense on checking ("debit" means the checking account's debit card).
- "got paid 26 hours" → paycheck, hours 26. "paid 26h net 430" → paycheck with net_pay 430.
- "refund 20 uniqlo" → income on the account mentioned.
- MetroCard, OMNY, subway and bus fares go in Transportation.
- If the amount or what it was for is missing, use kind "unclear" and ask one short question.`,
    content: text,
    schema: QuickEntrySchema,
  });
}
