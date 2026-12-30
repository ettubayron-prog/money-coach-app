import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import { formatShortDate, todayNY } from "@/lib/dates";
import { savingsIdeas, type Idea } from "@/lib/savings-ideas";
import { OFFERS, isStale, STALE_AFTER_DAYS } from "@/lib/offers";
import Link from "next/link";
import { addDays } from "@/lib/dates";
import { CHECKED_ON, INTERNET_TIPS, PHONE_ALTERNATIVES, PHONE_NET, PHONE_TIPS, STUDENT_TIPS } from "@/lib/student-tips";
import { cn } from "@/lib/utils";
import { PageHeader, Loading } from "@/components/page-header";
import { dismissOffer } from "./actions";

export default function SavingsPage() {
  return (
    <>
      <PageHeader title="Savings" back="/more" />
      <Suspense fallback={<Loading />}>
        <Ideas />
      </Suspense>
    </>
  );
}

const KIND_LABEL: Record<Idea["kind"], string> = {
  offer: "Student price",
  overlap: "Overlap",
  price: "Price went up",
  fee: "Fees",
  budget: "Budget",
};

async function Ideas() {
  const supabase = await createClient();
  const today = todayNY();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) throw new Error("Log in again.");
  const { subscriptions, perMonth, ideas, dismissed } = await savingsIdeas(supabase, userId, today);

  // Phone and internet bills: charges from the last 90 days whose name matches a provider.
  const { data: billTx, error: billErr } = await supabase
    .from("transactions")
    .select("merchant, amount, date")
    .eq("type", "expense")
    .gte("date", addDays(today, -90))
    .lte("date", today)
    .limit(2000);
  if (billErr) throw billErr;
  const byMerchant = new Map<string, number>();
  for (const t of billTx.filter((t) => PHONE_NET.test(t.merchant) && t.amount >= 10)) byMerchant.set(t.merchant, (byMerchant.get(t.merchant) ?? 0) + t.amount);
  // Total over 90 days → per month.
  const bills = [...byMerchant].map(([merchant, total]) => ({ merchant, perMonth: Math.round((total / 3) * 100) / 100 })).sort((a, b) => b.perMonth - a.perMonth);

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Ideas</h2>
        {ideas.length === 0 ? (
          <p className="rounded-2xl bg-card shadow-sm p-4 text-sm text-muted-foreground">Nothing to flag right now.</p>
        ) : (
          <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
            {ideas.map((idea, i) => (
              <li key={i} className="flex flex-col gap-1 p-3">
                <div className="flex items-baseline gap-2">
                  <span className={cn("shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium", idea.kind === "fee" || idea.kind === "budget" ? "bg-warning-bg text-warning" : "bg-muted text-muted-foreground")}>
                    {KIND_LABEL[idea.kind]}
                  </span>
                  <p className="min-w-0 flex-1 text-sm font-medium">{idea.title}</p>
                  {idea.yearly !== null && idea.yearly > 0 && <p className="shrink-0 text-sm font-medium tabular-nums">{formatMoney(idea.yearly)}/yr</p>}
                </div>
                <p className="text-xs text-muted-foreground">{idea.detail}</p>
                {idea.url && (
                  <div className="flex items-center justify-between gap-3">
                    <a href={idea.url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center text-xs underline underline-offset-2">
                      Official page
                    </a>
                    {idea.offerId && (
                      <form action={dismissOffer}>
                        <input type="hidden" name="offer_id" value={idea.offerId} />
                        <button className="min-h-11 text-xs text-muted-foreground underline underline-offset-2" aria-label={`Not for me: ${idea.title}`}>
                          Not for me
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">
          Every idea comes from your own transactions or from offers checked by hand on the company&apos;s page. Nothing here is made up by AI.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Your phone and internet</h2>
        {bills.length === 0 ? (
          <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground shadow-sm">
            No phone or internet bill found in your charges yet. It shows up here once it appears in your transactions.
          </p>
        ) : (
          <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
            {bills.map((b) => (
              <li key={b.merchant} className="flex items-center gap-3 p-3">
                <p className="min-w-0 flex-1 truncate text-sm font-medium">{b.merchant}</p>
                <div className="text-right">
                  <p className="text-sm font-medium tabular-nums">{formatMoney(b.perMonth)}/mo</p>
                  <p className="text-xs text-muted-foreground tabular-nums">{formatMoney(b.perMonth * 12)}/yr</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-col gap-2 rounded-2xl bg-card p-4 shadow-sm">
          <p className="text-sm font-medium">Phone: same signal, lower price</p>
          <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
            {PHONE_TIPS.map((t) => (
              <li key={t}>• {t}</li>
            ))}
          </ul>
          <ul className="flex flex-col gap-1.5 pt-1">
            {PHONE_ALTERNATIVES.map((a) => (
              <li key={a.name} className="text-xs">
                <a href={a.url} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2">
                  {a.name}
                </a>{" "}
                <span className="text-muted-foreground">{a.note}</span>
              </li>
            ))}
          </ul>
          <p className="pt-1 text-sm font-medium">Internet at home</p>
          <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
            {INTERNET_TIPS.map((t) => (
              <li key={t}>• {t}</li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Prices change often. We don&apos;t show prices here because they weren&apos;t checked on each company&apos;s page. Look at the real price on its page before switching (list checked {formatShortDate(CHECKED_ON)}).
          </p>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Student savings</h2>
        <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
          {STUDENT_TIPS.map((t) => (
            <li key={t.title} className="flex flex-col gap-0.5 p-3">
              <p className="text-sm font-medium">{t.title}</p>
              <p className="text-xs text-muted-foreground">
                {t.detail}
                {t.url && (
                  <>
                    {" "}
                    <a href={t.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                      Official page
                    </a>
                  </>
                )}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-sm">
        <Link href="/subscriptions" className="underline underline-offset-2">
          See all subscriptions and the day each is charged ({subscriptions.length}, {formatMoney(perMonth)}/mo)
        </Link>
      </p>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Offers catalog</h2>
        <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
          {OFFERS.filter((o) => !dismissed.includes(o.id)).map((o) => (
            <li key={o.id} className="flex flex-col gap-0.5 p-3">
              <p className="text-sm font-medium">
                {o.merchant}: {o.offer} · {formatMoney(o.monthlyPrice)}/mo
              </p>
              <p className="text-xs text-muted-foreground">{o.requirement}</p>
              <p className={cn("text-xs", isStale(o, today) ? "text-warning" : "text-muted-foreground")}>
                Checked {formatShortDate(o.verifiedOn)}
                {isStale(o, today) && ` · more than ${STALE_AFTER_DAYS} days ago, recheck before trusting it`} ·{" "}
                <a href={o.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                  official page
                </a>
              </p>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          To add an offer, check it on the company&apos;s own page and ask for it to be added to <code>lib/offers.ts</code> with the date you checked.
        </p>
      </section>
    </div>
  );
}
