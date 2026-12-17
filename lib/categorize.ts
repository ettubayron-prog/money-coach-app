import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { askForJson, AiUnavailableError, MODEL_FAST } from "./ai/claude";

// Sorting spending into categories, in two steps:
//   1. Your rules ("Chipotle → Eating out"). Free, instant, always win.
//   2. Claude (the fast model) for the rest, in one batch. Sure → saved.
//      Not sure → its guess is saved but the purchase waits in "To review".
// Every time you confirm or fix a category in To review, a rule is saved,
// so the same merchant never needs Claude (or you) again.

type Client = SupabaseClient<Database>;
type Rule = { text_pattern: string; category_id: string };
type Candidate = { id: string; merchant: string; original_description: string; amount: number; accounts: { type: string } | null };

const AI_BATCH = 100; // rows per Claude call
const AI_MAX = 300; // per run; anything beyond waits for "Sort with AI" in To review

// IDs travel in the request URL, so update them 50 at a time.
async function updateIds(
  supabase: Client,
  ids: string[],
  values: { category_id?: string; needs_review: boolean }
) {
  for (let i = 0; i < ids.length; i += 50) {
    const { error } = await supabase.from("transactions").update(values).in("id", ids.slice(i, i + 50));
    if (error) throw error;
  }
}

// A rule's pattern is the merchant name in lowercase ("chipotle").
export function ruleKey(merchant: string) {
  return merchant.trim().toLowerCase();
}

export async function loadRules(supabase: Client): Promise<Rule[]> {
  const { data, error } = await supabase.from("categorization_rules").select("text_pattern, category_id");
  if (error) throw error;
  // Longer patterns first, so "uber eats" wins over "uber".
  return data.sort((a, b) => b.text_pattern.length - a.text_pattern.length);
}

// Same merchant, or the pattern appears in the bank's original text.
export function matchRule(rules: Rule[], merchant: string, description: string): Rule | undefined {
  const m = ruleKey(merchant);
  // "uber eats" is food: a rule for "uber" (rides) must not catch it.
  const d = description.toLowerCase().replace(/uber\s*\*?\s*eats/g, "eats");
  return rules.find((r) => r.text_pattern === m) ?? rules.find((r) => r.text_pattern.length >= 4 && d.includes(r.text_pattern));
}

export type SortResult = { byRule: number; byAi: number; toReview: number; aiError: string | null };

// Sorts expenses that have no category yet or still wait for review.
// Pass `ids` or `importId` to limit it; with neither it sorts everything pending.
export async function sortTransactions(supabase: Client, scope: { ids?: string[]; importId?: string } = {}): Promise<SortResult> {
  const result: SortResult = { byRule: 0, byAi: 0, toReview: 0, aiError: null };
  if (scope.ids && scope.ids.length === 0) return result;

  let query = supabase
    .from("transactions")
    .select("id, merchant, original_description, amount, category_id, needs_review, accounts(type)")
    .eq("type", "expense")
    .or("category_id.is.null,needs_review.eq.true")
    .order("date", { ascending: false })
    .limit(2000);
  if (scope.ids) query = query.in("id", scope.ids);
  if (scope.importId) query = query.eq("import_id", scope.importId);
  const { data: pending, error } = await query;
  if (error) throw error;
  if (pending.length === 0) return result;

  // Step 1: rules.
  const rules = await loadRules(supabase);
  const byCategory = new Map<string, string[]>();
  const left: Candidate[] = [];
  for (const t of pending) {
    const rule = matchRule(rules, t.merchant, t.original_description);
    if (rule) byCategory.set(rule.category_id, [...(byCategory.get(rule.category_id) ?? []), t.id]);
    // Already guessed by Claude and waiting for you: don't ask Claude again.
    else if (!t.category_id) left.push(t);
    else result.toReview++;
  }
  for (const [categoryId, ids] of byCategory) {
    await updateIds(supabase, ids, { category_id: categoryId, needs_review: false });
    result.byRule += ids.length;
  }
  if (left.length === 0) return result;

  // Step 2: Claude, for what no rule covers.
  const { data: categories, error: catError } = await supabase.from("categories").select("id, name").order("sort_order");
  if (catError) throw catError;
  const batch = left.slice(0, AI_MAX);
  result.toReview += left.length - batch.length;

  try {
    const examples = await pastExamples(supabase, categories);
    const chunks: Candidate[][] = [];
    for (let i = 0; i < batch.length; i += AI_BATCH) chunks.push(batch.slice(i, i + AI_BATCH));
    const answers = await Promise.all(chunks.map((c) => askClaude(supabase, c, categories, examples)));

    const sure = new Map<string, string[]>();
    const unsure = new Map<string, string[]>();
    const noIdea: string[] = [];
    chunks.forEach((chunk, ci) => {
      const byIndex = new Map(answers[ci].map((a) => [a.i, a]));
      chunk.forEach((t, i) => {
        const a = byIndex.get(i);
        const category = a?.category ? categories.find((c) => c.name === a.category) : undefined;
        if (!category) return noIdea.push(t.id);
        const target = a!.confidence === "high" ? sure : unsure;
        target.set(category.id, [...(target.get(category.id) ?? []), t.id]);
      });
    });

    for (const [categoryId, ids] of sure) {
      await updateIds(supabase, ids, { category_id: categoryId, needs_review: false });
      result.byAi += ids.length;
    }
    for (const [categoryId, ids] of unsure) {
      await updateIds(supabase, ids, { category_id: categoryId, needs_review: true });
      result.toReview += ids.length;
    }
    if (noIdea.length) {
      await updateIds(supabase, noIdea, { needs_review: true });
      result.toReview += noIdea.length;
    }
  } catch (e) {
    // No key, spend limit reached, Claude busy…: everything simply waits in To review.
    result.aiError = e instanceof AiUnavailableError ? e.message : "Claude couldn't sort these right now.";
    if (!(e instanceof AiUnavailableError)) console.error("Categorizing failed:", e);
    const ids = batch.map((t) => t.id);
    await updateIds(supabase, ids, { needs_review: true });
    result.toReview += ids.length;
  }
  return result;
}

// How you've sorted things before, so Claude copies your habits.
async function pastExamples(supabase: Client, categories: { id: string; name: string }[]) {
  const { data } = await supabase
    .from("transactions")
    .select("merchant, category_id")
    .eq("type", "expense")
    .eq("needs_review", false)
    .not("category_id", "is", null)
    .order("date", { ascending: false })
    .limit(300);
  const seen = new Map<string, string>();
  for (const t of data ?? []) {
    const name = categories.find((c) => c.id === t.category_id)?.name;
    if (name && !seen.has(t.merchant)) seen.set(t.merchant, name);
    if (seen.size >= 40) break;
  }
  return [...seen].map(([merchant, category]) => `${merchant} → ${category}`);
}

async function askClaude(supabase: Client, rows: Candidate[], categories: { name: string }[], examples: string[]) {
  const names = categories.map((c) => c.name) as [string, ...string[]];
  const schema = z.object({
    items: z.array(
      z.object({
        i: z.number().int().describe("The row number"),
        category: z.enum(names).nullable().describe("One category name exactly as listed, or null if you can't tell"),
        confidence: z.enum(["high", "medium", "low"]),
      })
    ),
  });
  const lines = rows.map(
    (t, i) => `${i} | ${t.merchant} | ${t.original_description.slice(0, 80)} | $${t.amount.toFixed(2)} | ${t.accounts?.type ?? "?"}`
  );
  const answer = await askForJson({
    supabase,
    feature: "categorize",
    model: MODEL_FAST,
    effort: "low",
    maxTokens: 8000,
    instructions: `Sort each purchase into one budget category.
Categories: ${names.join("; ")}.
${examples.length ? `How this user sorted merchants before (follow these):\n${examples.join("\n")}\n` : ""}
- Groceries and supermarkets → food/groceries. Restaurants, cafes, delivery, fast food → eating out.
- MTA, OMNY, subway, bus, Uber, Lyft, Citi Bike → transportation. Uber Eats and DoorDash are food delivery → eating out.
- Use "high" only when the merchant clearly fits one category. Pharmacies, big stores (CVS, Target, Amazon), Venmo, Zelle, ATM and unknown names → "medium" or "low".
- Answer every row number exactly once.`,
    content: `Row | Merchant | Bank text | Amount | Account\n${lines.join("\n")}`,
    schema,
  });
  return answer.items;
}

// You picked a category in To review (or on Transactions): save it, remember
// it as a rule for this merchant, and sort anything else waiting from it.
export async function setCategoryAndLearn(supabase: Client, transactionId: string, categoryId: string) {
  const { data: tx, error } = await supabase
    .from("transactions")
    .update({ category_id: categoryId, needs_review: false })
    .eq("id", transactionId)
    .select("merchant")
    .single();
  if (error) throw error;

  const { error: ruleError } = await supabase
    .from("categorization_rules")
    .upsert(
      { text_pattern: ruleKey(tx.merchant), category_id: categoryId, updated_at: new Date().toISOString() },
      { onConflict: "user_id,text_pattern" }
    );
  if (ruleError) throw ruleError;

  // Others from the same merchant that still wait for review.
  const { data: same, error: sameError } = await supabase
    .from("transactions")
    .update({ category_id: categoryId, needs_review: false })
    .eq("type", "expense")
    .eq("merchant", tx.merchant)
    .eq("needs_review", true)
    .select("id");
  if (sameError) throw sameError;
  return { merchant: tx.merchant, alsoSorted: same.length };
}
