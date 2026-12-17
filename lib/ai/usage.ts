import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";

// Price per 1 million tokens, in USD (from Anthropic's pricing page, Oct 2026).
// Cache writes cost 1.25× input, cache reads 0.1× input.
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-opus-5-5": { input: 4, output: 20 },
  // Possible server-side fallback models:
  "claude-sonnet-5": { input: 2, output: 10 },
  "claude-opus-5": { input: 5, output: 25 },
  "claude-opus-4-8": { input: 5, output: 25 },
};

type Usage = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};

export function estimateCost(model: string, u: Usage): number {
  const price = PRICES[model];
  if (!price) return 0;
  const cacheRead = u.cache_read_input_tokens ?? 0;
  const cacheWrite = u.cache_creation_input_tokens ?? 0;
  return (
    (u.input_tokens * price.input +
      cacheWrite * price.input * 1.25 +
      cacheRead * price.input * 0.1 +
      u.output_tokens * price.output) /
    1_000_000
  );
}

export async function logUsage(supabase: SupabaseClient<Database>, feature: string, model: string, usage: Usage, userId?: string) {
  const { error } = await supabase.from("ai_usage").insert({
    // Cron jobs run without a login, so they pass the user id; otherwise the database fills it in.
    ...(userId ? { user_id: userId } : {}),
    feature,
    model,
    input_tokens: usage.input_tokens,
    output_tokens: usage.output_tokens,
    cache_read_tokens: usage.cache_read_input_tokens ?? 0,
    cache_write_tokens: usage.cache_creation_input_tokens ?? 0,
    cost_usd: estimateCost(model, usage),
  });
  // Logging must never break the feature itself.
  if (error) console.error("Couldn't log AI usage:", error.message);
}
