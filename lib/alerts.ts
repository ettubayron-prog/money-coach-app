import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { formatMoney } from "./format";
import { addDays, formatShortDate } from "./dates";
import { after, before, cardStatus, daysBetween } from "./card";
import { eventsBetween } from "./schedule";
import { billsDue } from "./budget";
import { loadSubscriptions } from "./load-subscriptions";
import { listConnections } from "@/lib/bank-sync";
import { plaidConfigured } from "@/lib/plaid";
import { syncProblem } from "./bank-status";
import { renderEmail, type Email } from "@/lib/email";
import { sendEmail } from "@/lib/email-send";

type Client = SupabaseClient<Database>;
export type Alert = { key: string; line: string };

// shortcut: fixed thresholds, move to Settings if they ever feel wrong.
const LARGE_CHARGE = 100;
const LOW_BALANCE = 100;

// Two reminders per payment: a week ahead (sent any day 3–7 days before)
// and right before (0–2 days). Windows instead of exact days, so a missed
// or late cron run still sends it; alerts_sent stops it from repeating.
function windowFor(days: number): "7d" | "2d" | null {
  if (days >= 3 && days <= 7) return "7d";
  if (days >= 0 && days <= 2) return "2d";
  return null;
}
const inDays = (d: number) => (d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`);

// Everything that should be emailed today. Works with the admin client
// (cron, no login), so every query filters by user_id itself.
export async function paymentAlerts(supabase: Client, userId: string, today: string): Promise<Alert[]> {
  const [subs, payments, accounts, transfers, reminders, big] = await Promise.all([
    loadSubscriptions(supabase, today, userId),
    supabase.from("scheduled_payments").select("*").eq("user_id", userId),
    supabase.from("accounts").select("*").eq("user_id", userId),
    supabase.from("transactions").select("account_id, date, amount").eq("user_id", userId).eq("type", "transfer").gte("date", addDays(today, -70)),
    supabase.from("credit_reminders").select("id, title, remind_on").eq("user_id", userId).eq("done", false).lte("remind_on", today),
    supabase
      .from("transactions")
      .select("id, date, merchant, amount, accounts(name)")
      .eq("user_id", userId)
      .eq("type", "expense")
      .gte("amount", LARGE_CHARGE)
      .gte("date", addDays(today, -3)),
  ]);
  if (payments.error) throw payments.error;
  if (accounts.error) throw accounts.error;
  if (transfers.error) throw transfers.error;
  if (reminders.error) throw reminders.error;

  const alerts: Alert[] = [];

  // A bank that stopped syncing. The key holds the last sync that worked, so it's sent once per failure.
  // listConnections never reads the token, and the raw error stays out of the email.
  for (const c of plaidConfigured() ? await listConnections(userId) : []) {
    if (!syncProblem(c)) continue;
    alerts.push({ key: `bank:${c.id}:${c.last_synced_at ?? "never"}`, line: `${c.institution_name ?? "Your bank"} isn't syncing, so your balances may be old. Open Bank sync in Money Coach.` });
  }

  // Scheduled payments due in the next 7 days.
  for (const e of eventsBetween(today, addDays(today, 7), payments.data, [])) {
    const days = daysBetween(today, e.date);
    const w = windowFor(days);
    if (!w) continue;
    const p = payments.data.find((x) => x.id === e.sourceId)!;
    const acct = accounts.data.find((a) => a.id === p.account_id);
    const covers = acct && acct.type !== "credit" ? (acct.current_balance >= p.amount ? ` ${acct.name} has ${formatMoney(acct.current_balance)}.` : ` Heads up: ${acct.name} has only ${formatMoney(acct.current_balance)}.`) : "";
    alerts.push({ key: `payment:${p.id}:${e.date}:${w}`, line: `${p.name}: ${formatMoney(p.amount)} due ${inDays(days)} (${formatShortDate(e.date)}).${covers}` });
  }

  for (const card of accounts.data.filter((a) => a.type === "credit")) {
    const paidAfter = (date: string) => transfers.data.filter((t) => t.account_id === card.id && t.date > date && t.date <= today).reduce((s, t) => s + t.amount, 0);
    const st = cardStatus(card, paidAfter, today);

    // Card payment due date (for the statement that last closed).
    if (card.statement_closing_day && card.payment_due_day) {
      const closed = before(addDays(today, 1), card.statement_closing_day); // latest closing, today included
      const due = after(closed, card.payment_due_day);
      const days = daysBetween(today, due);
      const w = windowFor(days);
      const known = st.statement && st.statement.date === closed ? st.statement : null;
      if (w && !(known && known.left === 0)) {
        const what = known
          ? `${formatMoney(known.left)} left of the ${formatMoney(known.balance)} statement balance`
          : "check the Chase app for the statement balance (or import the statement PDF)";
        alerts.push({ key: `card-due:${card.id}:${due}:${w}`, line: `${card.name} payment due ${inDays(days)} (${formatShortDate(due)}): ${what}. Paying it in full avoids interest.` });
      }
    }

    // High utilization 3 days before the statement closes.
    if (st.nextClosing && st.daysToClosing !== null && st.daysToClosing <= 3 && st.utilization?.level === "high") {
      alerts.push({
        key: `util:${card.id}:${st.nextClosing}`,
        line: `${card.name} closes ${inDays(st.daysToClosing)} (${formatShortDate(st.nextClosing)}) at ${Math.round(st.utilization.pct * 100)}% used. Paying ${formatMoney(st.payTo30)} before then brings it to 30%; that's the balance usually reported for your credit score.`,
      });
    }
  }
  // Large charges, like Rocket Money: anything big you might not recognize.
  for (const t of big.data ?? []) {
    alerts.push({ key: `large:${t.id}`, line: `Large charge: ${formatMoney(t.amount)} at ${t.merchant} on ${formatShortDate(t.date)}${t.accounts?.name ? ` (${t.accounts.name})` : ""}. Not you? Call your bank.` });
  }

  // Subscriptions and bills in the next 7 days that your money won't cover.
  const soon = billsDue(addDays(today, -3), addDays(today, 7), payments.data, subs);
  const total = soon.reduce((s, b) => s + b.amount, 0);
  const cash = accounts.data.filter((a) => a.type !== "credit").reduce((s, a) => s + a.current_balance, 0);
  const owed = accounts.data.filter((a) => a.type === "credit").reduce((s, a) => s + Math.max(0, a.current_balance), 0);
  // Compared in whole cents: float leftovers must not read as being short.
  if (soon.length && Math.round((cash - owed) * 100) < Math.round(total * 100)) {
    const list = soon.map((b) => `${b.name} ${formatMoney(b.amount)} (${formatShortDate(b.date)})`).join(", ");
    alerts.push({
      key: `short:${soon[0].date}`,
      line: `Not enough for what's coming: ${list}. You have ${formatMoney(cash)}${owed ? ` and owe ${formatMoney(owed)} on your card` : ""}, so you're ${formatMoney(total - (cash - owed))} short.`,
    });
  }
  // A subscription that just charged more than last time.
  for (const s of subs) {
    if (!s.priceUp || daysBetween(s.lastDate, today) > 7) continue;
    alerts.push({ key: `price:${s.merchant}:${s.lastDate}`, line: `${s.merchant} went up from ${formatMoney(s.priceUp.from)} to ${formatMoney(s.priceUp.to)}.` });
  }

  // Low balance in checking, at most once a week per account.
  const week = Math.floor(Date.parse(today) / (7 * 86_400_000));
  for (const a of accounts.data.filter((x) => x.type === "checking" && x.current_balance < LOW_BALANCE)) {
    alerts.push({ key: `low:${a.id}:${week}`, line: `Low balance: ${a.name} has ${formatMoney(a.current_balance)}.` });
  }

  // Your own credit reminders, once, on (or after) their day.
  for (const r of reminders.data) {
    alerts.push({ key: `reminder:${r.id}`, line: `Reminder (${formatShortDate(r.remind_on)}): ${r.title}` });
  }
  return alerts;
}

export function alertsEmail(alerts: Alert[]): Email {
  return renderEmail(
    alerts.length === 1 ? "1 reminder from Money Coach" : `${alerts.length} reminders from Money Coach`,
    null,
    [{ heading: "Coming up", lines: alerts.map((a) => a.line) }]
  );
}

// The daily job: work out today's alerts, skip the ones already sent,
// send one email, then remember what was sent.
export async function runPaymentAlerts(supabase: Client, userId: string, to: string, today: string, opts: { dryRun: boolean }) {
  const all = await paymentAlerts(supabase, userId, today);
  const { data: sent, error } = await supabase.from("alerts_sent").select("alert_key").eq("user_id", userId).in("alert_key", all.length ? all.map((a) => a.key) : ["-"]);
  if (error) throw error;
  const done = new Set(sent.map((s) => s.alert_key));
  const fresh = all.filter((a) => !done.has(a.key));
  if (fresh.length === 0) return { alerts: 0, sent: false, reason: "Nothing new to send today.", email: null };

  const email = alertsEmail(fresh);
  if (opts.dryRun) return { alerts: fresh.length, sent: false, reason: "Preview only.", email };
  const result = await sendEmail(to, email);
  if (result.sent) {
    const { error: e } = await supabase.from("alerts_sent").insert(fresh.map((a) => ({ user_id: userId, alert_key: a.key })));
    if (e) throw e;
  }
  return { alerts: fresh.length, sent: result.sent, reason: result.reason ?? null, email };
}
