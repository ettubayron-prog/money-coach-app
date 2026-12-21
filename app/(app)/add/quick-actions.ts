"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { interpretQuickEntry } from "@/lib/ai/quick-entry";
import { AiUnavailableError } from "@/lib/ai/claude";
import { addManualTransaction } from "@/lib/ledger";
import { loadRules } from "@/lib/categorize";
import { asksAlways, learnKey, matchRule } from "@/lib/rules";
import { cleanMerchant } from "@/lib/merchant";
import { recordPaycheck } from "@/lib/paychecks";
import { formatMoney } from "@/lib/format";
import { parseDate } from "@/lib/import/parse";
import { todayNY } from "@/lib/dates";

export type Saved = {
  id: string;
  merchant: string;
  description: string;
  amount: number;
  date: string;
  account: string;
  type: "expense" | "income";
  categoryId: string | null;
  alwaysAsk: boolean;
  askLocked: boolean; // mixed stores: can't be turned off
};
export type QuickState = { ok: boolean; message: string; saved?: Saved } | null;

// "12 chipotle credit" / "got paid 26 hours" → a saved transaction or paycheck.
export async function quickEntry(_prev: QuickState, formData: FormData): Promise<QuickState> {
  const text = String(formData.get("text") ?? "").trim().slice(0, 200);
  if (!text) return { ok: false, message: "Type something like “12 chipotle credit”." };

  const supabase = await createClient();
  const today = todayNY();
  const [accounts, categories] = await Promise.all([
    supabase.from("accounts").select("id, name, type").order("created_at").order("name"),
    supabase.from("categories").select("id, name").order("sort_order"),
  ]);
  if (accounts.error || categories.error) return { ok: false, message: "Couldn't load your accounts." };
  if (accounts.data.length === 0) return { ok: false, message: "Add an account first (More → Accounts)." };

  try {
    const entry = await interpretQuickEntry(supabase, text, { today, categories: categories.data.map((c) => c.name) });
    if (entry.kind === "unclear") return { ok: false, message: entry.question ?? "Can you add the amount and what it was for?" };

    const date = (entry.date && parseDate(entry.date)) || today;
    const byType = (type: string) => accounts.data.find((a) => a.type === type);
    const fallbackType = entry.kind === "expense" ? "credit" : "checking";
    const account =
      (entry.account !== "unspecified" && byType(entry.account)) || byType(fallbackType) || accounts.data[0];

    if (entry.kind === "paycheck") {
      if (!entry.hours || entry.hours <= 0) return { ok: false, message: "How many hours was this paycheck for?" };
      if (entry.hours > 200) return { ok: false, message: `${entry.hours} hours looks like a typo. Try again.` };
      const deposit = byType("checking") ?? account;
      const p = await recordPaycheck(supabase, { payDate: date, hours: entry.hours, realNet: entry.net_pay, accountId: deposit.id });
      refresh();
      return {
        ok: true,
        message: `Paycheck saved: ${entry.hours} h → ${formatMoney(p.net)} take-home${p.estimated ? " (estimated, add the real net from your stub when you have it)" : ""} into ${deposit.name}.${p.matchedDeposit ? " Matched the deposit already imported from your bank." : ""}`,
      };
    }

    if (!entry.amount || entry.amount <= 0) return { ok: false, message: "What was the amount?" };
    if (entry.amount > 100000) return { ok: false, message: "That amount looks like a typo. Try again." };
    // Your rule for this merchant beats Claude's guess.
    const description = entry.description ?? text;
    const rules = await loadRules(supabase);
    const rule = entry.kind === "expense" ? matchRule(rules, cleanMerchant(description), description) : undefined;
    const category = rule
      ? categories.data.find((c) => c.id === rule.category_id)
      : categories.data.find((c) => c.name.toLowerCase() === entry.category?.toLowerCase());
    const tx = await addManualTransaction(supabase, {
      accountId: account.id,
      date,
      amount: entry.amount,
      type: entry.kind,
      // No merchant override: the ledger cleans the name the same way imports do,
      // so "chipotle" here and "CHIPOTLE 2291" from the bank become one merchant.
      description,
      categoryId: entry.kind === "expense" ? (category?.id ?? null) : null,
      needsReview: entry.kind === "expense" && !rule && (!category || entry.confidence === "low" || asksAlways(rules, cleanMerchant(description), description)),
    });
    refresh();
    return {
      ok: true,
      saved: {
        id: tx.id,
        merchant: tx.merchant,
        description,
        amount: tx.amount,
        date,
        account: account.name,
        type: entry.kind,
        categoryId: tx.category_id,
        alwaysAsk: asksAlways(rules, tx.merchant, description),
        askLocked: learnKey(tx.merchant, description) === null,
      },
      message: `Saved ${formatMoney(tx.amount)} · ${tx.merchant} · ${entry.kind === "expense" ? (category ? `${category.name}${rule ? " (your rule)" : tx.needs_review ? "? (check it in Review)" : ""}` : "needs a category (see Review)") : "income"} · ${account.name}`,
    };
  } catch (e) {
    if (e instanceof AiUnavailableError) return { ok: false, message: `${e.message} Use the form below instead.` };
    return { ok: false, message: e instanceof Error ? e.message : "Couldn't save that." };
  }
}
