"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { firstError, formObject, optionalNumber } from "@/lib/form-data";
import { todayNY } from "@/lib/dates";
import { goalPlan } from "@/lib/goals";
import { recentHistory } from "@/lib/history";
import { findTheDifference, type Suggestions } from "@/lib/ai/savings";
import { AiUnavailableError } from "@/lib/ai/claude";
import type { ActionState } from "@/components/form";

const goalSchema = z.object({
  name: z.string().trim().min(1, "Name the goal").max(60),
  target_amount: z.coerce.number().positive("Enter how much you want to save").max(1_000_000),
  current_amount: optionalNumber,
  target_date: z.iso.date("Pick a date"),
});

export async function addGoal(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = goalSchema.safeParse(formObject(formData));
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const supabase = await createClient();
  if (parsed.data.target_date <= todayNY()) return { ok: false, message: "Pick a date in the future." };
  const { error } = await supabase.from("savings_goals").insert({
    name: parsed.data.name,
    target_amount: parsed.data.target_amount,
    current_amount: Math.max(0, parsed.data.current_amount ?? 0),
    target_date: parsed.data.target_date,
  });
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: `Goal "${parsed.data.name}" added.` };
}

// "Add money" (or take some out with a negative number).
export async function addToGoal(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({ id: z.uuid(), amount: z.coerce.number().refine((n) => n !== 0, "Enter an amount").refine((n) => Math.abs(n) <= 1_000_000) })
    .safeParse(formObject(formData));
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: goal, error } = await supabase.from("savings_goals").select("current_amount").eq("id", parsed.data.id).single();
  if (error) return { ok: false, message: error.message };
  const next = Math.max(0, Math.round((goal.current_amount + parsed.data.amount) * 100) / 100);
  const { error: e } = await supabase.from("savings_goals").update({ current_amount: next }).eq("id", parsed.data.id);
  if (e) return { ok: false, message: e.message };
  refresh();
  return { ok: true, message: "Saved." };
}

export async function deleteGoal(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  await supabase.from("savings_goals").delete().eq("id", id.data);
  refresh();
}

export type DifferenceResult = { ok: true; data: Suggestions } | { ok: false; message: string };

export async function whereToFindIt(): Promise<DifferenceResult> {
  const supabase = await createClient();
  const today = todayNY();
  try {
    const [goals, settings, history] = await Promise.all([
      supabase.from("savings_goals").select("*"),
      supabase.from("user_settings").select("hourly_rate").single(),
      recentHistory(supabase, today),
    ]);
    if (goals.error) throw goals.error;
    if (settings.error) throw settings.error;
    const open = goals.data.map((g) => ({ g, plan: goalPlan(g, today) })).filter((x) => x.plan.remaining > 0 && x.plan.daysLeft > 0);
    const needed = open.reduce((s, x) => s + x.plan.perMonth, 0);
    const gap = needed - (history.avgLeft ?? 0);
    if (gap <= 0) return { ok: false, message: "No gap: what you usually have left already covers your goals." };

    const data = await findTheDifference(supabase, {
      gap,
      neededPerMonth: needed,
      history,
      hourlyRate: settings.data.hourly_rate,
      goals: open.map((x) => ({ name: x.g.name, remaining: x.plan.remaining, targetDate: x.g.target_date })),
    });
    return { ok: true, data };
  } catch (e) {
    if (e instanceof AiUnavailableError) return { ok: false, message: e.message };
    console.error("Goal suggestions failed:", e);
    return { ok: false, message: "Couldn't get suggestions right now. Try again in a minute." };
  }
}
