// Merges rules that now mean the same merchant and re-sorts one month's
// rule-sorted purchases. Shows what it would do; add --apply to do it.
//
//   node --env-file=.env.local scripts/fix-rules.mts [--month=2026-12] [--apply]

import { planRuleFix } from "../lib/rules-fix.ts";
import { allRows, backup, getUserId, monthArg, must, supabase } from "./admin.mts";

const apply = process.argv.includes("--apply");
const month = monthArg("2026-12");

const userId = await getUserId();
const rules = await allRows((from, to) => supabase.from("categorization_rules").select("*").eq("user_id", userId).order("id").range(from, to));
const txs = await allRows((from, to) =>
  supabase.from("transactions").select("id, date, merchant, original_description, category_id, needs_review").eq("user_id", userId).eq("type", "expense").order("id").range(from, to)
);
const categories = must(await supabase.from("categories").select("id, name").eq("user_id", userId));
const name = (id: string | null) => categories.find((c) => c.id === id)?.name ?? "To review";

const plan = planRuleFix(rules, txs, month);
for (const r of plan.deleteRules) console.log(`delete rule  "${r.text_pattern}" (${name(r.category_id)})`);
for (const r of plan.renameRules) console.log(`rename rule  "${r.from}" → "${r.to}"`);
for (const u of plan.updates) {
  const t = txs.find((x) => x.id === u.id)!;
  console.log(`${u.date}  ${t.merchant} → ${u.merchant} · ${name(t.category_id)} → ${name(u.category_id)}`);
}
console.log(`\n${plan.deleteRules.length} rules to delete, ${plan.renameRules.length} to rename, ${plan.updates.length} purchases to update.`);

if (apply) {
  backup("fix-rules", { rules, transactions: txs.filter((t) => plan.updates.some((u) => u.id === t.id)) });
  // Purchases first: if this stops halfway, a second run still sees the old rules.
  for (const u of plan.updates) {
    must(await supabase.from("transactions").update({ merchant: u.merchant, category_id: u.category_id, needs_review: u.needs_review }).eq("id", u.id));
  }
  // Delete before renaming: a renamed rule may take the deleted one's name.
  for (const r of plan.deleteRules) must(await supabase.from("categorization_rules").delete().eq("id", r.id));
  for (const r of plan.renameRules) must(await supabase.from("categorization_rules").update({ text_pattern: r.to }).eq("id", r.id));
  console.log("Done.");
} else console.log("Dry run: nothing changed. Add --apply to do it.");
