// Which of your rules applies to a purchase. No database, so scripts and tests can use it.
import { isKnownBrand, stripRedaction } from "./merchant.ts";

// A rule with no category means "always ask me for this merchant".
export type Rule = { text_pattern: string; category_id: string | null };

// A rule's pattern is the merchant name in lowercase ("chipotle").
export function ruleKey(merchant: string) {
  return stripRedaction(merchant).toLowerCase();
}

// Stores that sell a bit of everything: no rule, you're asked every time.
const ALWAYS_ASK = new Set(["target", "walmart", "amazon", "zelle"]);

// "Zelle payment to JANE DOE JPM99ab12" → "jane doe". The bank's reference has digits.
function zelleName(description: string): string | null {
  const found = stripRedaction(description).match(/\bzelle (?:payment )?(?:to|from) (.+)$/i);
  const name = found?.[1].split(" ").filter((w) => !/\d/.test(w)).join(" ").toLowerCase();
  return name || null;
}

// What a rule learned from this purchase would be filed under; null = don't learn one.
export function learnKey(merchant: string, description: string): string | null {
  const key = ruleKey(merchant);
  if (key === "zelle") {
    const name = zelleName(description);
    return name ? `zelle:${name}` : null;
  }
  return ALWAYS_ASK.has(key) ? null : key;
}

const words = (text: string) => ` ${ruleKey(text).split(/[^\p{L}\p{N}']+/u).filter(Boolean).join(" ")} `;

// Never sorted without you: mixed stores, plus merchants you marked yourself.
export function asksAlways(rules: Rule[], merchant: string, description: string): boolean {
  const key = learnKey(merchant, description);
  return key === null || rules.some((r) => r.category_id === null && ruleKey(r.text_pattern) === key);
}

// 1. A rule for exactly this merchant. 2. The longest rule whose words all appear
// in it. Known brands stop at step 1, so "uber" can't catch "Uber Eats". The
// bank's raw text is only read when there is no merchant name.
export function matchRule<R extends Rule>(rules: R[], merchant: string, description: string): R | undefined {
  if (asksAlways(rules, merchant, description)) return undefined;
  const learned = learnKey(merchant, description);
  const key = ruleKey(merchant);
  const exact = rules.find((r) => ruleKey(r.text_pattern) === learned);
  // Zelle is one merchant and many people: only that person's rule counts.
  if (exact || isKnownBrand(merchant)) return exact;
  const target = words(key || description);
  return rules
    .filter((r) => r.category_id && words(r.text_pattern).trim() && target.includes(words(r.text_pattern)))
    .sort((a, b) => b.text_pattern.length - a.text_pattern.length)[0];
}
