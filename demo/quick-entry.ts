// Stands in for lib/ai/quick-entry.ts: reads one typed line with fixed rules.
import type { QuickEntry } from "../lib/ai/quick-entry";
import { guessCategory } from "./rules.ts";

export function parseLine(text: string, ctx: { today: string; categories: string[] }): QuickEntry {
  const entry: QuickEntry = {
    kind: "unclear", amount: null, description: null, account: "unspecified", category: null,
    confidence: "low", hours: null, net_pay: null, date: null, question: null,
  };
  let rest = ` ${text.replace(/\s+/g, " ").trim()} `;
  const take = (pattern: RegExp) => {
    const found = rest.match(pattern);
    if (found) rest = rest.replace(found[0], " ");
    return found;
  };

  if (take(/ yesterday(?= )/i)) entry.date = new Date(Date.parse(ctx.today) - 86_400_000).toISOString().slice(0, 10);
  take(/ today(?= )/i);
  const account = take(/ (credit|checking|savings|cash|debit)(?: card)?(?= )/i)?.[1].toLowerCase();
  if (account) entry.account = account === "debit" ? "checking" : (account as QuickEntry["account"]);

  const hours = rest.match(/(\d+(?:\.\d+)?) ?(?:h\b|hrs?\b|hours?\b)/i);
  if (hours && /paid|paycheck|pay ?day/i.test(rest)) {
    const net = rest.match(/net \$?(\d+(?:\.\d{1,2})?)/i);
    return { ...entry, kind: "paycheck", hours: Number(hours[1]), net_pay: net ? Number(net[1]) : null };
  }

  const refund = take(/ refund(?:ed)?(?= )/i);
  // The amount is a number standing on its own, so "7-eleven" stays a name.
  const amount = take(/ \$?(\d[\d,]*(?:\.\d{1,2})?|\.\d{1,2})\$?(?= )/);
  const description = rest.trim().replace(/^(?:at|for|on) /i, "");
  if (!amount || !description) return { ...entry, question: "Add an amount and what it was for, like “12 chipotle credit”." };

  const category = refund ? null : guessCategory(description, ctx.categories);
  return {
    ...entry,
    kind: refund ? "income" : "expense",
    amount: Number(amount[1].replace(/,/g, "")),
    description: description[0].toUpperCase() + description.slice(1),
    category,
    confidence: category ? "high" : "low",
  };
}

export async function interpretQuickEntry(_supabase: unknown, text: string, ctx: { today: string; categories: string[] }) {
  return parseLine(text, ctx);
}
