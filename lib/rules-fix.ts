// One-off cleanup after the matching fix (scripts/fix-rules.mts). Plain functions.
import { cleanMerchant } from "./merchant.ts";
import { learnKey, matchRule, ruleKey, type Rule } from "./rules.ts";

export type StoredRule = Rule & { id: string; updated_at: string };
export type StoredTx = {
  id: string;
  date: string;
  merchant: string;
  original_description: string;
  category_id: string | null;
  needs_review: boolean;
};

// The matcher as it was. The database doesn't record who set a category, so
// "a rule set this one" means: the old matcher gives the category it has today.
function oldMatch(rules: Rule[], merchant: string, description: string) {
  const m = merchant.trim().toLowerCase();
  const d = description.toLowerCase().replace(/uber\s*\*?\s*eats/g, "eats");
  const byLength = [...rules].sort((a, b) => b.text_pattern.length - a.text_pattern.length);
  return byLength.find((r) => r.text_pattern === m) ?? byLength.find((r) => r.text_pattern.length >= 4 && d.includes(r.text_pattern));
}

export function planRuleFix(rules: StoredRule[], expenses: StoredTx[], month: string) {
  // 1. Rules that now mean the same merchant: the most recently used one stays.
  const newest = new Map<string, StoredRule>();
  const deleteRules: StoredRule[] = [];
  for (const r of [...rules].sort((a, b) => b.updated_at.localeCompare(a.updated_at))) {
    const key = ruleKey(r.text_pattern);
    // Big stores (and Zelle with no person) are asked every time now.
    if (newest.has(key) || (!key.startsWith("zelle:") && learnKey(key, "") === null)) deleteRules.push(r);
    else newest.set(key, r);
  }
  const renameRules = [...newest].filter(([key, r]) => key !== r.text_pattern).map(([key, r]) => ({ id: r.id, from: r.text_pattern, to: key }));
  const merged = [...newest].map(([key, r]) => ({ text_pattern: key, category_id: r.category_id }));

  // 2. Stored names with the marker, and the month's rule-sorted purchases.
  const updates: { id: string; date: string; merchant: string; category_id: string | null; needs_review: boolean }[] = [];
  for (const t of expenses) {
    const merchant = t.merchant.includes("••") ? cleanMerchant(t.original_description) : t.merchant;
    let { category_id, needs_review } = t;
    const sortedByRule =
      t.date.startsWith(month) && !needs_review && category_id !== null && oldMatch(rules, t.merchant, t.original_description)?.category_id === category_id;
    if (sortedByRule) {
      const now = matchRule(merged, merchant, t.original_description);
      category_id = now?.category_id ?? null;
      needs_review = !now;
    }
    if (merchant !== t.merchant || category_id !== t.category_id) updates.push({ id: t.id, date: t.date, merchant, category_id, needs_review });
  }
  return { deleteRules, renameRules, updates };
}
