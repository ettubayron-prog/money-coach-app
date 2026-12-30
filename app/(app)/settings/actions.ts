"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { firstError, formObject } from "@/lib/form-data";
import { todayNY } from "@/lib/dates";
import { runPaymentAlerts } from "@/lib/alerts";
import { runWeeklyReport } from "@/lib/report";
import { renderEmail } from "@/lib/email";
import { sendEmail } from "@/lib/email-send";
import type { ActionState } from "@/components/form";

const settingsSchema = z.object({
  hourly_rate: z.coerce.number().positive("Enter your hourly rate").max(1000),
  take_home_percent: z.coerce.number().min(1).max(100),
  alert_email: z.preprocess((v) => (v === "" ? null : v), z.email("That email doesn't look right").nullable()),
});

export async function saveSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = settingsSchema.safeParse(formObject(formData));
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) return { ok: false, message: "Log in again." };
  const { error } = await supabase.from("user_settings").update(parsed.data).eq("user_id", userId);
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: "Saved." };
}

export type Preview = { ok: true; subject: string; html: string; note: string } | { ok: false; message: string };

async function me() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) throw new Error("Log in again.");
  const { data: s } = await supabase.from("user_settings").select("alert_email").eq("user_id", userId).single();
  return { supabase, userId, to: s?.alert_email || process.env.ALERT_EMAIL_TO || String(claims?.claims.email ?? "") };
}

// What today's 8 am email would say (nothing is sent or marked as sent).
export async function previewAlerts(): Promise<Preview> {
  try {
    const { supabase, userId } = await me();
    const r = await runPaymentAlerts(supabase, userId, "", todayNY(), { dryRun: true });
    if (!r.email) return { ok: false, message: `${r.reason} No payment is due in the next 7 days that hasn't been emailed already.` };
    return { ok: true, subject: r.email.subject, html: r.email.html, note: `${r.alerts} reminder(s) would go out at 8 am.` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Couldn't build the preview." };
  }
}

export async function previewWeekly(): Promise<Preview> {
  try {
    const { supabase, userId } = await me();
    const r = await runWeeklyReport(supabase, userId, "", todayNY(), { dryRun: true });
    return r.email ? { ok: true, subject: r.email.subject, html: r.email.html, note: "This is what Sunday's email would look like today." } : { ok: false, message: r.reason ?? "Nothing to show." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Couldn't build the preview." };
  }
}

export async function sendTestEmail(): Promise<ActionState> {
  try {
    const { to } = await me();
    const r = await sendEmail(to, renderEmail("Money Coach test email", "If you can read this, payment alerts and the weekly report will reach you here.", []));
    return r.sent ? { ok: true, message: `Sent to ${to}. Check your inbox (and spam).` } : { ok: false, message: r.reason ?? "Not sent." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Couldn't send." };
  }
}
