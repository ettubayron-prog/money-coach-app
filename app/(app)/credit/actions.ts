"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { firstError, formObject, optionalInt, optionalText } from "@/lib/form-data";
import type { ActionState } from "@/components/form";
import { CATALOG } from "@/lib/card-catalog";

const empty = (v: unknown) => (v === "" || v === null ? undefined : v);

export async function addScore(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      score: z.coerce.number().int().min(300, "Scores go from 300 to 850").max(850, "Scores go from 300 to 850"),
      scored_on: z.iso.date("Pick the date"),
      source: optionalText,
    })
    .safeParse(formObject(formData));
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("credit_scores").insert({ ...parsed.data, source: parsed.data.source ?? null });
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: "Score saved." };
}

export async function saveTargets(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      credit_target_score: optionalInt(300, 850),
      credit_util_target: z.coerce.number().int().min(1).max(100),
      credit_months_open: z.coerce.number().int().min(0).max(120),
    })
    .safeParse(formObject(formData));
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) return { ok: false, message: "Log in again." };
  const { error } = await supabase
    .from("user_settings")
    .update({ ...parsed.data, credit_target_score: parsed.data.credit_target_score ?? null })
    .eq("user_id", userId);
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: "Checklist saved." };
}

const percent = z.preprocess(empty, z.coerce.number().min(0).max(20).optional());

export async function addCard(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      name: z.string().trim().min(1, "Name the card").max(60),
      role: z.enum(["current", "target"]),
      annual_fee: z.preprocess(empty, z.coerce.number().min(0).max(1000).default(0)),
      base_rate: z.preprocess(empty, z.coerce.number().min(0).max(20).default(1)),
      url: z.preprocess(empty, z.url("Paste the issuer's page link").optional()),
      verified_on: z.preprocess(empty, z.iso.date().optional()),
      opened_on: z.preprocess(empty, z.iso.date().optional()),
    })
    .safeParse(formObject(formData));
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };

  // Category rates come in as "rate_<category id>" fields; blank = base rate.
  const rates: { category_id: string; rate: number }[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("rate_")) continue;
    const r = percent.safeParse(value);
    if (!r.success) return { ok: false, message: "Category rates must be 0–20%." };
    if (r.data !== undefined) rates.push({ category_id: key.slice(5), rate: r.data });
  }

  const d = parsed.data;
  if (d.role === "target" && !d.verified_on) return { ok: false, message: "Add the date you checked the card's details on the issuer's page." };
  const supabase = await createClient();
  const { error } = await supabase.from("card_profiles").insert({
    name: d.name,
    role: d.role,
    annual_fee: d.annual_fee,
    base_rate: d.base_rate,
    rates,
    url: d.url ?? null,
    verified_on: d.verified_on ?? null,
    opened_on: d.opened_on ?? null,
  });
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: `${d.name} added.` };
}

export async function deleteCard(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  await supabase.from("card_profiles").delete().eq("id", id.data);
  refresh();
}

export async function addReminder(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({ title: z.string().trim().min(1, "What should you remember?").max(120), remind_on: z.iso.date("Pick a date") })
    .safeParse(formObject(formData));
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("credit_reminders").insert(parsed.data);
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: "Reminder added. It'll also come by email that day." };
}

export async function reminderDone(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  if (formData.get("delete")) await supabase.from("credit_reminders").delete().eq("id", id.data);
  else await supabase.from("credit_reminders").update({ done: true }).eq("id", id.data);
  refresh();
}

// One tap: choose your goal card from the list. Replaces any earlier goal.
export async function setGoal(formData: FormData) {
  const card = CATALOG.find((c) => c.id === String(formData.get("card")));
  if (!card) return;
  const supabase = await createClient();
  await supabase.from("card_profiles").delete().eq("role", "target");
  await supabase.from("card_profiles").insert({
    name: card.name,
    role: "target",
    annual_fee: card.annualFee,
    base_rate: card.baseMultiple,
    rates: [],
    url: card.url,
    verified_on: card.verifiedOn,
  });
  refresh();
}

// Which card you have now and when you opened it (the route starts there).
export async function setCurrent(formData: FormData) {
  const opened_on = z.iso.date().safeParse(formData.get("opened_on"));
  if (!opened_on.success) return;
  const supabase = await createClient();
  const { data: account } = await supabase.from("accounts").select("name").eq("type", "credit").order("created_at").limit(1).maybeSingle();
  if (!account) return;
  const card = CATALOG.find((c) => c.id === formData.get("card"));
  const profile = {
    name: card?.name ?? account.name,
    annual_fee: card?.annualFee ?? 0,
    base_rate: card?.baseMultiple ?? 0,
    url: card?.url ?? null,
    verified_on: card?.verifiedOn ?? null,
    opened_on: opened_on.data,
  };
  const { data: mine } = await supabase.from("card_profiles").select("id").eq("role", "current").limit(1).maybeSingle();
  const { error } = mine
    ? await supabase.from("card_profiles").update(profile).eq("id", mine.id)
    : await supabase.from("card_profiles").insert({ ...profile, role: "current" });
  if (error) throw error;
  refresh();
}
