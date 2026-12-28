"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/components/form";

// One form holds every category's budget as "budget_<id>" fields.
export async function saveBudgets(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const updates: { id: string; monthly_budget: number }[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("budget_")) continue;
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount < 0) return { ok: false, message: "Budgets must be $0 or more." };
    updates.push({ id: key.slice("budget_".length), monthly_budget: Math.round(amount * 100) / 100 });
  }

  const supabase = await createClient();
  for (const u of updates) {
    const { error } = await supabase.from("categories").update({ monthly_budget: u.monthly_budget }).eq("id", u.id);
    if (error) return { ok: false, message: error.message };
  }
  refresh();
  return { ok: true, message: "Budgets saved." };
}

const newCategory = z.object({
  name: z.string().trim().min(1, "Name is required").max(40),
  monthly_budget: z.coerce.number().min(0),
});

export async function addCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = newCategory.safeParse({ name: formData.get("name"), monthly_budget: formData.get("monthly_budget") || 0 });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { count } = await supabase.from("categories").select("id", { count: "exact", head: true });
  const { error } = await supabase.from("categories").insert({ ...parsed.data, sort_order: (count ?? 0) + 1 });
  if (error) {
    return { ok: false, message: error.code === "23505" ? "You already have a category with that name." : error.message };
  }
  refresh();
  return { ok: true, message: `Added "${parsed.data.name}".` };
}

// The one-tap fix on Home for a bill that costs more than its budget.
export async function setBudget(formData: FormData) {
  const input = z.object({ id: z.uuid(), amount: z.coerce.number().positive() }).parse({ id: formData.get("id"), amount: formData.get("amount") });
  const supabase = await createClient();
  const { error } = await supabase.from("categories").update({ monthly_budget: input.amount }).eq("id", input.id);
  if (error) throw error;
  refresh();
}
