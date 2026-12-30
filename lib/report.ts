import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { formatMoney } from "./format";
import { addDays, formatShortDate } from "./dates";
import { summarizeMonth } from "./budget";
import { goalPlan } from "./goals";
import { eventsBetween } from "./schedule";
import { askForJson, MODEL_MAIN } from "@/lib/ai/claude";
import { renderEmail, type Email, type Section } from "@/lib/email";
import { sendEmail } from "@/lib/email-send";
import { savingsIdeas } from "./savings-ideas";

type Client = SupabaseClient<Database>;

const NoteSchema = z.object({
  summary: z.string().describe("2–3 short, friendly sentences about the week"),
  tips: z.array(z.string()).max(2).describe("Up to 2 small, concrete things to try next week, from these numbers only"),
});

// The Sunday email: last 7 days, this month so far, what's coming, goals.
// Numbers are computed here; Claude only writes the short note on top.
export async function weeklyReport(supabase: Client, userId: string, today: string): Promise<Email> {
  const weekStart = addDays(today, -6);
  const ym = today.slice(0, 7);
  const [txs, categories, payments, cards, goals] = await Promise.all([
    supabase
      .from("transactions")
      .select("id, date, merchant, amount, type, category_id, accounts(type), splits:transaction_splits(category_id, amount)")
      .eq("user_id", userId)
      .gte("date", addDays(today, -13) < `${ym}-01` ? addDays(today, -13) : `${ym}-01`)
      .lte("date", today)
      .neq("type", "transfer")
      .limit(5000),
    supabase.from("categories").select("id, name, monthly_budget").eq("user_id", userId).order("sort_order"),
    supabase.from("scheduled_payments").select("*").eq("user_id", userId),
    supabase.from("accounts").select("id, name, statement_closing_day, payment_due_day").eq("user_id", userId).eq("type", "credit"),
    supabase.from("savings_goals").select("*").eq("user_id", userId),
  ]);
  for (const r of [txs, categories, payments, cards, goals]) if (r.error) throw r.error;

  const rows = txs.data!.map((t) => ({ ...t, account_type: t.accounts?.type ?? "" }));
  const spentBetween = (from: string, to: string) =>
    rows.filter((t) => t.type === "expense" && t.date >= from && t.date <= to).reduce((s, t) => s + t.amount, 0);
  const thisWeek = spentBetween(weekStart, today);
  const lastWeek = spentBetween(addDays(today, -13), addDays(today, -7));
  const biggest = rows.filter((t) => t.type === "expense" && t.date >= weekStart).sort((a, b) => b.amount - a.amount).slice(0, 3);

  const month = summarizeMonth({
    ym,
    today,
    categories: categories.data!,
    transactions: rows.filter((t) => t.date.startsWith(ym)),
  });
  const attention = month.rows.filter((r) => r.pace === "over" || r.pace === "at risk");
  const upcoming = eventsBetween(addDays(today, 1), addDays(today, 7), payments.data!, cards.data!);
  const goalLines = goals.data!.map((g) => {
    const plan = goalPlan(g, today);
    return `${g.name}: ${formatMoney(g.current_amount)} of ${formatMoney(g.target_amount)}${plan.status === "behind" ? `, ${formatMoney(plan.behindBy)} behind` : plan.status === "done" ? ", done" : `, ${formatMoney(plan.perPaycheck)} per paycheck keeps you on track`}`;
  });

  const sections: Section[] = [
    {
      heading: "Last 7 days",
      lines: [
        `Spent ${formatMoney(thisWeek)}${lastWeek > 0 ? ` (week before: ${formatMoney(lastWeek)})` : ""}.`,
        ...biggest.map((t) => `${formatShortDate(t.date)} · ${t.merchant} · ${formatMoney(t.amount)}`),
      ],
    },
    {
      heading: `${month.month.label} so far`,
      lines: [
        `Income ${formatMoney(month.income)} · spent ${formatMoney(month.spent - month.refunds)} · left ${formatMoney(month.left)}.`,
        ...(attention.length
          ? attention.map((r) => `${r.name}: ${formatMoney(r.spent)} of ${formatMoney(r.budget)} (${r.pace === "over" ? `${formatMoney(-r.left)} over` : "at risk"})`)
          : ["Every category is on track."]),
      ],
    },
  ];
  if (upcoming.length) {
    sections.push({ heading: "Next 7 days", lines: upcoming.map((e) => `${formatShortDate(e.date)} · ${e.title}${e.amount ? ` · ${formatMoney(e.amount)}` : ""}`) });
  }
  if (goalLines.length) sections.push({ heading: "Goals", lines: goalLines });
  const { ideas } = await savingsIdeas(supabase, userId, today);
  if (ideas.length) {
    sections.push({
      heading: "Savings ideas",
      lines: ideas.slice(0, 3).map((i) => `${i.title}${i.yearly ? ` (about ${formatMoney(i.yearly)} a year)` : ""}`),
    });
  }

  // The short note on top. If Claude is unavailable, the email goes without it.
  let intro: string | null = null;
  try {
    const note = await askForJson({
      supabase,
      userId,
      feature: "weekly_report",
      model: MODEL_MAIN,
      effort: "low",
      maxTokens: 3000,
      instructions: `Write the opening of a college student's weekly budget email from the numbers below.
Warm, plain, no judgment, no emojis. Mention one thing that went well if anything did. Tips must come from these numbers (e.g. a category that's at risk).`,
      content: sections.map((s) => `${s.heading}:\n${s.lines.join("\n")}`).join("\n\n"),
      schema: NoteSchema,
    });
    intro = [note.summary, ...note.tips.map((t) => `Try: ${t}`)].join(" ");
  } catch (e) {
    console.error("Weekly note skipped:", e instanceof Error ? e.message : e);
  }

  return renderEmail(`Your week: ${formatMoney(thisWeek)} spent`, intro, sections);
}

export async function runWeeklyReport(supabase: Client, userId: string, to: string, today: string, opts: { dryRun: boolean }) {
  const key = `weekly:${today}`;
  if (!opts.dryRun) {
    const { data } = await supabase.from("alerts_sent").select("id").eq("user_id", userId).eq("alert_key", key).maybeSingle();
    if (data) return { sent: false, reason: "Already sent today.", email: null };
  }
  const email = await weeklyReport(supabase, userId, today);
  if (opts.dryRun) return { sent: false, reason: "Preview only.", email };
  const result = await sendEmail(to, email);
  if (result.sent) await supabase.from("alerts_sent").insert({ user_id: userId, alert_key: key });
  return { sent: result.sent, reason: result.reason ?? null, email };
}
