import Link from "next/link";
import { ChevronRight } from "lucide-react";

type Account = { id: string; type: string; statement_closing_day: number | null; payment_due_day: number | null };

// Without both days, the payment and utilization emails are skipped (lib/alerts.ts). The user enters them: never guess.
export function CardRemindersCallout({ accounts }: { accounts: Account[] }) {
  const card = accounts.find((a) => a.type === "credit" && (!a.statement_closing_day || !a.payment_due_day));
  if (!card) return null;
  return (
    <Link href={`/accounts/${card.id}`} className="flex min-h-13 items-center gap-3 rounded-2xl bg-card px-4 py-3">
      <span className="flex-1 text-[15px]">Card reminders are off. Add your closing and due dates.</span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
