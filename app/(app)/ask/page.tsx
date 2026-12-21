import { ArrowRight } from "lucide-react";

const EXAMPLES = ["Which subscriptions went up in price?", "What did I spend at Target in November?", "Can I afford a $90 jacket before payday?"];

// Placeholder: questions about your own money aren't built yet.
export default function AskPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="screen-title">Ask</h1>
        <p className="text-muted-foreground">Questions about your own money. Not ready yet.</p>
      </div>
      <section className="flex flex-col gap-2">
        <h2 className="section-label">Soon you can ask</h2>
        <ul className="flex flex-col gap-2">
          {EXAMPLES.map((q) => (
            <li key={q} className="rounded-2xl border px-4 py-3 text-[15px] text-muted-foreground">{q}</li>
          ))}
        </ul>
      </section>
      <div className="flex items-center gap-2 rounded-2xl border bg-card p-2">
        <input disabled aria-label="Ask about your money" placeholder="Ask about your money" className="h-11 min-w-0 flex-1 bg-transparent px-2" />
        <button disabled type="button" aria-label="Send" className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground opacity-50">
          <ArrowRight className="size-5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
