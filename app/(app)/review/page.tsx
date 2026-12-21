import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { Loading } from "@/components/page-header";
import { ReviewList } from "./review-list";

export default function ReviewPage() {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="screen-title">To review</h1>
        <p className="text-sm text-muted-foreground">
          Tap ✓ if the guess is right, or pick another category. The app remembers your choice, except for stores that sell a bit of everything.
        </p>
      </div>
      <Suspense fallback={<Loading />}>
        <Inbox />
      </Suspense>
    </div>
  );
}

async function Inbox() {
  const supabase = await createClient();
  const [pending, categories] = await Promise.all([
    supabase
      .from("transactions")
      .select("id, date, merchant, original_description, amount, category_id, accounts(name)")
      .eq("type", "expense")
      .eq("needs_review", true)
      .order("date", { ascending: false })
      .limit(200),
    supabase.from("categories").select("id, name").order("sort_order"),
  ]);
  if (pending.error) throw pending.error;
  if (categories.error) throw categories.error;

  return (
    <ReviewList
      categories={categories.data}
      rows={pending.data.map((t) => ({
        id: t.id,
        date: t.date,
        merchant: t.merchant,
        description: t.original_description,
        amount: t.amount,
        account: t.accounts?.name ?? "",
        guessId: t.category_id,
      }))}
    />
  );
}
