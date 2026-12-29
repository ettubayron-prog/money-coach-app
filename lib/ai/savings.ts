import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import type { History } from "../history";
import { askForJson, MODEL_MAIN } from "@/lib/ai/claude";

const SuggestionsSchema = z.object({
  summary: z.string().describe("One or two plain sentences about the gap"),
  suggestions: z
    .array(
      z.object({
        title: z.string().describe("Short, e.g. 'Eat out 2 fewer times a week'"),
        detail: z.string().describe("One or two sentences using the user's own numbers"),
        monthly_saving: z.number().describe("Realistic dollars per month this frees up"),
      })
    )
    .max(4),
});
export type Suggestions = z.infer<typeof SuggestionsSchema>;

// "Where do I find the difference?" on the Goals screen.
export async function findTheDifference(
  supabase: SupabaseClient<Database>,
  input: {
    gap: number; // dollars per month the goals need beyond what's usually left over
    neededPerMonth: number;
    history: History;
    hourlyRate: number;
    goals: { name: string; remaining: number; targetDate: string }[];
  }
): Promise<Suggestions> {
  const h = input.history;
  const lines = [
    `Goals need ${input.neededPerMonth.toFixed(2)}/month. Usually left over: ${h.avgLeft?.toFixed(2) ?? "unknown"}/month. Gap: ${input.gap.toFixed(2)}/month.`,
    `Goals: ${input.goals.map((g) => `${g.name} (${g.remaining.toFixed(2)} to go by ${g.targetDate})`).join("; ")}`,
    `Months: ${h.months.map((m) => `${m.label}: income ${m.income}, spent ${m.spent}, left ${m.left}`).join("; ")}`,
    `Average spending per category per month (budget): ${h.categories.map((c) => `${c.name} ${c.avgSpent} (${c.budget})`).join("; ")}`,
    `Top merchants per month: ${h.merchants.map((m) => `${m.merchant} ${m.perMonth}${m.recurring ? " recurring" : ""}`).join("; ")}`,
    `Job: part-time, ${input.hourlyRate}/hour, usually 20–25 hours a week, paid every 2 weeks.`,
  ];

  return askForJson({
    supabase,
    feature: "goal_suggestions",
    model: MODEL_MAIN,
    effort: "medium",
    maxTokens: 6000,
    instructions: `The user is a college student whose savings goals need more per month than they usually have left over.
Suggest up to 4 concrete ways to close the gap, using ONLY the numbers given. Biggest, easiest wins first.
- Point at specific categories or merchants that are above budget or large (e.g. eating out), with realistic cuts, not "stop completely".
- A recurring charge can be paused or cancelled if it's not essential.
- You may mention a few extra work hours as one option, with the math at their hourly rate (after roughly 18% taxes).
- You may suggest moving a goal's date later if the gap is large, with the new monthly amount.
- Never suggest credit cards, loans, investing or any financial product. No judgment, short sentences, US dollars.
- If the numbers don't add up to the full gap, say so honestly in the summary.`,
    content: lines.join("\n"),
    schema: SuggestionsSchema,
  });
}
