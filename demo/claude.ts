// Stands in for lib/ai/claude.ts: no Claude in the demo. Sorting uses fixed
// word lists; every other AI feature says it is off.
import type { z } from "zod";
import { guessCategory } from "./rules.ts";

export const MODEL_FAST = "demo-rules";
export const MODEL_MAIN = "demo-rules";
export const SAFETY_RULES = "";
export class AiUnavailableError extends Error {}

export async function askForJson<S extends z.ZodType>(opts: { feature: string; instructions: string; content: unknown; schema: S }): Promise<z.infer<S>> {
  if (opts.feature !== "categorize") throw new AiUnavailableError("This needs Claude, which is off in the demo.");
  const names = opts.instructions.match(/^Categories: (.*)\.$/m)?.[1].split("; ") ?? [];
  // Rows look like "0 | Merchant | Bank text | $1.00 | credit", after a header line.
  const items = String(opts.content)
    .split("\n")
    .slice(1)
    .map((line) => {
      const [i, merchant, text] = line.split(" | ");
      const category = guessCategory(`${merchant} ${text}`, names);
      return { i: Number(i), category, confidence: category ? "high" : "low" };
    });
  return opts.schema.parse({ items });
}
