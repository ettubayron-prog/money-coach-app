import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import { logUsage } from "./usage";

// Two models, both set by environment variables:
//  - FAST: categorizing and one-line entries (cheap, quick)
//  - MAIN: reading PDF statements and writing the weekly report
export const MODEL_FAST = process.env.ANTHROPIC_MODEL_FAST || "claude-haiku-5-5";
export const MODEL_MAIN = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

// Security rule: this goes at the top of the system prompt of EVERY call.
export const SAFETY_RULES = `You are part of Money Coach, a personal budgeting app for one college student in New York (USD).
Rules you must always follow:
- Never give investment advice. Never recommend, rank or suggest a specific financial product (stocks, crypto, funds, credit cards, loans, accounts), and never tell the user to buy, sell, open or close one. You may explain how credit works and do math about a card the user chose themselves.
- Never output or repeat a full card or account number. If you see one, use only its last 4 digits.
- Stick to budgeting, spending, saving and explaining how features like statements and due dates work.`;

let client: Anthropic | null = null;
function anthropic() {
  // Reads ANTHROPIC_API_KEY from the environment.
  client ??= new Anthropic();
  return client;
}

export class AiUnavailableError extends Error {}

type Content = Anthropic.Beta.BetaContentBlockParam[] | string;

// One structured request: Claude must answer with JSON matching `schema`.
// Usage is logged to the ai_usage table so Settings can show the monthly cost.
export async function askForJson<S extends z.ZodType>(opts: {
  supabase: SupabaseClient<Database>;
  feature: string;
  model: string;
  instructions: string;
  content: Content;
  schema: S;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
  userId?: string; // only for cron jobs (no login)
}): Promise<z.infer<S>> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new AiUnavailableError("ANTHROPIC_API_KEY is not set, so AI features are off.");
  }

  let response;
  try {
    response = await anthropic().beta.messages.parse({
      model: opts.model,
      max_tokens: opts.maxTokens ?? 16000,
      system: `${SAFETY_RULES}\n\n${opts.instructions}`,
      messages: [{ role: "user", content: opts.content }],
      output_config: { format: betaZodOutputFormat(opts.schema), effort: opts.effort ?? "low" },
      // If a safety filter declines, Anthropic retries on its recommended
      // fallback model. Models without fallbacks just run normally.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) throw new AiUnavailableError("The Anthropic API key is invalid.");
    if (error instanceof Anthropic.RateLimitError) throw new AiUnavailableError("Claude is busy (rate limit). Try again in a minute.");
    if (error instanceof Anthropic.APIError && error.status === 400 && /credit balance|spend limit|usage limit/i.test(error.message)) {
      throw new AiUnavailableError("Your Anthropic spend limit or credit balance was reached.");
    }
    throw error;
  }

  await logUsage(opts.supabase, opts.feature, response.model, response.usage, opts.userId);

  if (response.stop_reason === "refusal") throw new Error("Claude declined this request.");
  if (response.stop_reason === "max_tokens") throw new Error("The answer was too long. Try a shorter file.");
  if (!response.parsed_output) throw new Error("Claude's answer couldn't be read. Try again.");
  return response.parsed_output;
}
