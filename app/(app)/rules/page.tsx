import { Suspense } from "react";
import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { learnKey } from "@/lib/rules";
import { PageHeader, Loading } from "@/components/page-header";
import { Button } from "@/components/ui/button";

async function removeRule(formData: FormData) {
  "use server";
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  await supabase.from("categorization_rules").delete().eq("id", id.data);
  refresh();
}

export default function RulesPage() {
  return (
    <>
      <PageHeader title="Rules" back="/more" />
      <p className="mb-4 text-sm text-muted-foreground">
        Each time you pick a category in To review or on Transactions, the app saves a rule for that merchant. Rules always
        win over the AI. Delete one if it was a mistake; nothing already sorted changes.
      </p>
      <Suspense fallback={<Loading />}>
        <RuleList />
      </Suspense>
    </>
  );
}

async function RuleList() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categorization_rules")
    .select("id, text_pattern, categories(name)")
    .order("text_pattern");
  if (error) throw error;
  // Old rules for always-ask stores are ignored, so don't show them as active.
  const rules = data.filter((r) => learnKey(r.text_pattern, "") !== null || r.text_pattern.startsWith("zelle:"));
  if (rules.length === 0) return <p className="text-sm text-muted-foreground">No rules yet. They appear as you review purchases.</p>;

  return (
    <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
      {rules.map((r) => (
        <li key={r.id} className="flex items-center gap-3 p-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium capitalize">{r.text_pattern}</p>
            <p className="truncate text-xs text-muted-foreground">→ {r.categories?.name ?? "Always ask me"}</p>
          </div>
          <form action={removeRule}>
            <input type="hidden" name="id" value={r.id} />
            <Button type="submit" variant="ghost" size="sm" aria-label={`Delete rule for ${r.text_pattern}`}>✕</Button>
          </form>
        </li>
      ))}
    </ul>
  );
}
