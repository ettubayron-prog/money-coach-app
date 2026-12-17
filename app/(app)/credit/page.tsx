import { ConfirmButton } from "@/components/confirm-button";
import { Suspense } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { NativeSelect, fieldClass } from "@/components/form";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import { addDays, formatShortDate, todayNY } from "@/lib/dates";
import { shiftMonth } from "@/lib/budget";
import { cardStatus, daysBetween } from "@/lib/card";
import { nextSteps, readiness, yearlyRewards, type Check } from "@/lib/credit";
import { cn } from "@/lib/utils";
import { CardArt } from "@/components/card-art";
import { STAGES, beforeMovingOn, routeTo } from "@/lib/card-route";
import { monthsBetween } from "@/lib/credit";
import { PageHeader, Loading } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { deleteCard, reminderDone, setGoal, setCurrent } from "./actions";
import { CATALOG, bestForSpending, cardFit, whyIt, type Kind, type Stage } from "@/lib/card-catalog";
import { CardForm, ReminderForm, ScoreChart, ScoreForm, TargetsForm } from "./credit-forms";

export default function CreditPage() {
  return (
    <>
      <PageHeader title="Credit goals" back="/more" />
      <Suspense fallback={<Loading />}>
        <Credit />
      </Suspense>
    </>
  );
}

async function Credit() {
  const supabase = await createClient();
  const today = todayNY();
  const firstMonth = shiftMonth(today.slice(0, 7), -3);
  const [scores, profiles, reminders, settings, cards, categories, expenses, transfers] = await Promise.all([
    supabase.from("credit_scores").select("*").order("scored_on", { ascending: false }).limit(24),
    supabase.from("card_profiles").select("*").order("role").order("created_at"),
    supabase.from("credit_reminders").select("*").eq("done", false).order("remind_on"),
    supabase.from("user_settings").select("credit_target_score, credit_util_target, credit_months_open").single(),
    supabase.from("accounts").select("*").eq("type", "credit").order("created_at"),
    supabase.from("categories").select("id, name").order("sort_order"),
    // The last 3 full months of spending, for the rewards math.
    supabase.from("transactions").select("date, amount, category_id, merchant").eq("type", "expense").gte("date", `${firstMonth}-01`).lt("date", `${today.slice(0, 7)}-01`).limit(5000),
    supabase.from("transactions").select("account_id, date, amount").eq("type", "transfer").gte("date", addDays(today, -70)),
  ]);
  for (const r of [scores, profiles, reminders, settings, cards, categories, expenses, transfers]) if (r.error) throw r.error;

  const s = settings.data!;
  const latest = scores.data![0] ?? null;
  const previous = scores.data![1] ?? null;

  // Checklist inputs from your first credit card.
  const card = cards.data![0];
  const st = card
    ? cardStatus(card, (d) => transfers.data!.filter((t) => t.account_id === card.id && t.date > d && t.date <= today).reduce((x, t) => x + t.amount, 0), today)
    : null;
  const current = profiles.data!.filter((p) => p.role === "current");
  const targets = profiles.data!.filter((p) => p.role === "target");
  const oldestOpened = current.map((p) => p.opened_on).filter((d): d is string => Boolean(d)).sort()[0] ?? null;
  const checks = readiness({
    latestScore: latest,
    targetScore: s.credit_target_score,
    utilTarget: s.credit_util_target,
    currentUtilization: st?.utilization?.pct ?? null,
    lastStatementUtilization: st?.statement && card?.credit_limit ? st.statement.balance / card.credit_limit : null,
    lastStatementPaidInFull: st?.statement ? st.statement.left === 0 : null,
    oldestCardOpened: oldestOpened,
    monthsOpenTarget: s.credit_months_open,
    today,
  });

  const doneCount = checks.filter((c) => c.ok === true).length;
  const steps = nextSteps({
    today,
    latestScore: latest,
    daysToClosing: st?.daysToClosing ?? null,
    nextClosing: st?.nextClosing ?? null,
    payTo: s.credit_util_target <= 10 ? st?.payTo10 ?? 0 : st?.payTo30 ?? 0,
    utilTarget: s.credit_util_target,
    statement: st?.statement ? { left: st.statement.left, due: st.statement.due, daysToDue: st.statement.daysToDue } : null,
    oldestCardOpened: oldestOpened,
    monthsOpenTarget: s.credit_months_open,
  });

  // Average spending per category per month (months with any spending).
  const monthsUsed = new Set(expenses.data!.map((t) => t.date.slice(0, 7))).size || 1;
  const perMonth = new Map<string | null, number>();
  for (const t of expenses.data!) perMonth.set(t.category_id, (perMonth.get(t.category_id) ?? 0) + t.amount / monthsUsed);
  const catName = (id: string | null) => categories.data!.find((c) => c.id === id)?.name ?? "Not sorted";
  const asProfile = (p: NonNullable<typeof profiles.data>[number]) => ({
    name: p.name,
    annual_fee: p.annual_fee,
    base_rate: p.base_rate,
    rates: Array.isArray(p.rates) ? (p.rates as { category_id: string; rate: number }[]) : [],
  });
  // A profile saved only for the opening date (0%, never checked) has no rewards to compare.
  const rewards = profiles.data!.filter((p) => !(p.role === "current" && !p.verified_on && p.base_rate === 0) && !CATALOG.some((c) => c.name === p.name)).map((p) => ({ p, r: yearlyRewards(asProfile(p), perMonth) }));

  // Yearly spending by kind and by merchant, for the goal card's fit.
  const kindOf = (id: string | null): Kind => {
    const n = categories.data!.find((c) => c.id === id)?.name ?? "";
    return /grocer/i.test(n) ? "groceries" : /eating|dining|restaurant|food/i.test(n) ? "dining" : "other";
  };
  const spendByKind: Record<Kind, number> = { dining: 0, groceries: 0, other: 0 };
  const merchantYearly = new Map<string, number>();
  for (const t of expenses.data!) {
    spendByKind[kindOf(t.category_id)] += (t.amount * 12) / monthsUsed;
    merchantYearly.set(t.merchant, (merchantYearly.get(t.merchant) ?? 0) + (t.amount * 12) / monthsUsed);
  }
  const goalCard = CATALOG.find((c) => c.name === targets[0]?.name) ?? null;
  const fit = goalCard ? cardFit(goalCard, spendByKind, merchantYearly) : null;
  const myCard = CATALOG.find((c) => c.name === current[0]?.name) ?? null;
  const myNet = myCard ? cardFit(myCard, spendByKind, merchantYearly).net : rewards.find((x) => x.p.role === "current")?.r.net ?? null;
  const myName = current[0]?.name ?? card?.name;
  const have = {
    months: oldestOpened ? monthsBetween(oldestOpened, today) : null,
    score: latest?.score ?? null,
    paidInFull: st?.statement ? st.statement.left === 0 : null,
    utilization: st?.utilization?.pct ?? null,
  };
  // Where you are: your card's stage, or the first one if you have a card we don't know.
  const hereStage = myCard?.stage ?? 1;
  // Within reach: your step, plus the next one once you meet what it takes.
  const readyForNext = hereStage < 4 && beforeMovingOn(hereStage, have).every((r) => r.ok === true);
  const reach = (hereStage + (readyForNext ? 1 : 0)) as Stage;
  const now = bestForSpending(spendByKind, merchantYearly, reach).filter((x) => x.card.name !== myName && x.fit.net > (myNet ?? 0)).slice(0, 3);
  const later = reach < 4 ? bestForSpending(spendByKind, merchantYearly, 4, (reach + 1) as Stage).find((x) => x.fit.net > (myNet ?? 0)) : undefined;
  const byStage = [...CATALOG].sort((a, b) => a.stage - b.stage || a.name.localeCompare(b.name));
  const VERDICT = {
    good: { label: "Looks like a good fit", tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" },
    maybe: { label: "So-so for you right now", tone: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" },
    no: { label: "Not worth it at your spending today", tone: "bg-destructive/10 text-destructive" },
  } as const;

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Best for your spending</h2>
        {expenses.data!.length === 0 ? (
          <p className="text-sm text-muted-foreground">Not enough spending history yet to compare.</p>
        ) : (
          <>
          {now.length === 0 && (
            <p className="rounded-2xl bg-card p-4 text-sm shadow-sm ring-2 ring-primary">
              <strong>Keep {myName}.</strong> No card at your step would give you more on your spending
              {myNet !== null && ` (about ${formatMoney(myNet)} a year)`}.
            </p>
          )}
          <ul className="flex flex-col gap-3">
            {[...now, ...(later ? [later] : [])].map(({ card: c, fit: f }) => {
              const isLater = c === later?.card;
              return (
                <li key={c.id} className={cn("flex flex-col gap-4 rounded-3xl bg-card p-4 shadow-sm", c === now[0]?.card && "ring-2 ring-primary")}>
                  <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                    {isLater ? "Later, not yet" : c === now[0]?.card ? "Best for you now" : f.net === now[0]?.fit.net ? "Tied for first" : "Also good"}
                  </p>
                  <div className={c === now[0]?.card ? "" : "mx-auto w-4/5"}><CardArt card={c} /></div>
                  <div className="flex items-end justify-between gap-3">
                    <p className="text-base font-medium leading-tight">{c.name}</p>
                    <p className="shrink-0 text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      +{formatMoney(f.net)}<span className="text-xs font-normal text-muted-foreground"> /yr</span>
                    </p>
                  </div>
                  <details className="text-xs text-muted-foreground">
                    <summary className="cursor-pointer">Why this card</summary>
                    <p className="mt-2">
                      {whyIt(c, spendByKind)}.{f.creditsValue > 0 && ` Plus ${formatMoney(f.creditsValue)} in credits where you already spend.`} {c.annualFee ? `Minus the ${formatMoney(c.annualFee)} fee.` : "No annual fee."}
                      {myNet !== null && ` ${formatMoney(f.net - myNet)} more than your card now.`}
                    </p>
                    <p className="mt-2">{c.needs}</p>
                  </details>
                  <form action={setGoal}>
                    <input type="hidden" name="card" value={c.id} />
                    <Button type="submit" variant="outline" className="h-11 w-full text-base">Show me the steps</Button>
                  </form>
                </li>
              );
            })}
          </ul>
          </>
        )}
        <p className="text-xs text-muted-foreground">
          Math on your last {monthsUsed} {monthsUsed === 1 ? "month" : "months"}, paying in full. Not licensed advice, and you don&apos;t need a new card to build credit.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">{goalCard ? "My goal card" : "Tap the card you want"}</h2>
        {goalCard && <CardArt card={goalCard} />}
        <form action={setGoal} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
          {byStage.map((c) => (
            <button key={c.id} type="submit" name="card" value={c.id} aria-pressed={c.id === goalCard?.id} aria-label={`Make ${c.name} my goal`} className={cn("w-28 shrink-0 rounded-xl border-2 p-0.5", c.id === goalCard?.id ? "border-primary" : "border-transparent")}>
              <CardArt card={c} small />
            </button>
          ))}
        </form>
        <p className="text-xs text-muted-foreground">Swipe to see all {CATALOG.length}.</p>
      </section>

      {goalCard && fit && (
        <section className="flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-sm">
          <span className={cn("w-fit rounded-full px-3 py-1 text-sm font-medium", VERDICT[fit.verdict].tone)}>{VERDICT[fit.verdict].label}</span>
          <p className="text-lg">
            {goalCard.annualFee ? <>It costs <strong>{formatMoney(goalCard.annualFee)}</strong> a year.</> : <>It costs <strong>nothing</strong> a year.</>}{" "}
            With how you spend, you&apos;d get back <strong>{formatMoney(fit.pointsValue + fit.creditsValue)}</strong>.
          </p>
          <p className={cn("text-3xl font-semibold tabular-nums", fit.net < 0 ? "text-destructive" : "text-emerald-700 dark:text-emerald-400")}>
            {fit.net < 0 ? `You'd lose ${formatMoney(-fit.net)}` : `You'd come out ${formatMoney(fit.net)} ahead`}
            <span className="block text-sm font-normal text-muted-foreground">per year, if you pay the full balance every month</span>
          </p>
          {myNet !== null && myName !== goalCard.name && (
            <p className="text-sm text-muted-foreground">
              {formatMoney(Math.abs(fit.net - myNet))} {fit.net >= myNet ? "more" : "less"} a year than your card now.
            </p>
          )}
          <details>
            <summary className="cursor-pointer text-sm font-medium">How it works</summary>
            <div className="mt-2 flex flex-col gap-2 text-sm">
              <ul className="flex flex-col gap-1">
                {goalCard.earn.map((e) => (
                  <li key={e.label}>{e.multiple}{goalCard.unit} · {e.label}</li>
                ))}
                <li>{goalCard.baseMultiple}{goalCard.unit} · everything else</li>
              </ul>
              {goalCard.extra && <p className="text-xs text-muted-foreground">{goalCard.extra}</p>}
              {goalCard.credits.length > 0 && (
                <>
                  <h3 className="font-medium">Credits (✓ = you already spend there)</h3>
                  <ul className="flex flex-col gap-1">
                    {fit.usable.map((u) => (
                      <li key={u.label} className="flex justify-between gap-2"><span>✓ {u.label}</span><span className="tabular-nums">{formatMoney(u.value)}</span></li>
                    ))}
                    {fit.unused.map((u) => (
                      <li key={u.label} className="flex justify-between gap-2 text-muted-foreground"><span>{u.label}</span><span className="tabular-nums">{formatMoney(u.value)}</span></li>
                    ))}
                  </ul>
                </>
              )}
              <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
                {goalCard.benefits.map((b) => <li key={b}>• {b}</li>)}
                <li>• {goalCard.needs}</li>
              </ul>
              <p className="text-xs text-muted-foreground">
                Based on your last {monthsUsed} {monthsUsed === 1 ? "month" : "months"} of spending. Checked {formatShortDate(goalCard.verifiedOn)} ·{" "}
                <a href={goalCard.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{goalCard.issuer} page</a>. Terms change: read them before applying.
              </p>
            </div>
          </details>
        </section>
      )}

      {goalCard && (
        <section className="flex flex-col gap-3">
          <h2 className="font-medium">How to get there</h2>
          <ol className="flex flex-col gap-3">
            {routeTo(goalCard.stage).map((stage, i) => {
              const isGoal = stage === goalCard.stage;
              const isHere = stage === hereStage && Boolean(card);
              const passed = stage < hereStage;
              const needs = isGoal ? [] : beforeMovingOn(stage, have);
              const options = CATALOG.filter((c) => c.stage === stage && c.id !== goalCard.id);
              return (
                <li key={stage} className={cn("flex flex-col gap-2 rounded-2xl bg-card p-4 shadow-sm", isHere && "ring-2 ring-primary")}>
                  <div className="flex items-center gap-3">
                    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold", passed || isHere ? "bg-primary text-primary-foreground" : "bg-muted")}>
                      {passed ? "✓" : i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{isGoal ? goalCard.name : STAGES[stage].title}</p>
                      <p className="text-xs text-muted-foreground">{isHere ? `You're here, with ${myName}` : isGoal ? "Your goal" : STAGES[stage].about}</p>
                    </div>
                  </div>
                  {needs.length > 0 && !passed && (
                    <>
                      <p className="text-xs font-medium">Before the next step</p>
                      <ul className="flex flex-col gap-1 text-sm">
                        {needs.map((n) => (
                          <li key={n.label} className={cn("flex gap-2", n.ok !== true && "text-muted-foreground")}>
                            <span className={cn("w-4 shrink-0 text-center", n.ok === true && "text-emerald-700 dark:text-emerald-400")} aria-label={n.ok === true ? "Done" : n.ok === false ? "Not yet" : "Unknown"}>
                              {n.ok === true ? "✓" : n.ok === false ? "○" : "?"}
                            </span>
                            {n.label}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {!isHere && !passed && !isGoal && (
                    <details>
                      <summary className="cursor-pointer text-xs text-muted-foreground">Cards at this step ({options.length})</summary>
                      <ul className="mt-2 grid grid-cols-3 gap-2">
                        {options.map((c) => (
                          <li key={c.id}>
                            <a href={c.url} target="_blank" rel="noopener noreferrer" aria-label={`${c.name}, issuer page`}><CardArt card={c} small /></a>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="text-xs text-muted-foreground">
            A general guide, not bank rules or a promise of approval. You don&apos;t need every step: each application can lower your score a few points, so skipping one is fine.
          </p>
        </section>
      )}

      {/* Same math for every card in the list, in alphabetical order. */}
      <details className="rounded-2xl bg-card p-4 shadow-sm">
        <summary className="cursor-pointer text-sm font-medium">Compare every card on my spending</summary>
        <table className="mt-3 w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="font-normal">Card</th>
              <th className="pl-2 text-right font-normal">Fee</th>
              <th className="pl-2 text-right font-normal">Back</th>
              <th className="pl-2 text-right font-normal">Net / year</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {CATALOG.map((c) => {
              const f = cardFit(c, spendByKind, merchantYearly);
              return (
                <tr key={c.id}>
                  <td className="py-2">{c.name}</td>
                  <td className="pl-2 text-right tabular-nums">${c.annualFee}</td>
                  <td className="pl-2 text-right tabular-nums">{formatMoney(f.pointsValue + f.creditsValue)}</td>
                  <td className={cn("pl-2 text-right font-medium tabular-nums", f.net < 0 && "text-destructive")}>{formatMoney(f.net)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-muted-foreground">Sign-up bonuses, rotating categories and interest aren&apos;t counted. This is math, not advice.</p>
      </details>

      <section className="flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-sm">
        <h2 className="font-medium">Do this now</h2>
        {targets[0] ? (
          <>
            {card && (!card.statement_closing_day || !card.payment_due_day) && (
              <Link href={`/accounts/${card.id}`} className="rounded-2xl bg-muted px-3 py-2 text-sm underline underline-offset-2">
                Add your card&apos;s closing and due days to get your dates
              </Link>
            )}
            {card && (
              <form action={setCurrent} className="flex flex-col gap-2 rounded-2xl bg-muted px-3 py-3">
                <label htmlFor="current_card" className="text-sm font-medium">Which card do you have, and since when?</label>
                <NativeSelect id="current_card" name="card" defaultValue={myCard?.id ?? ""}>
                  <option value="">Another card</option>
                  {CATALOG.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </NativeSelect>
                <div className="flex gap-2">
                  <Input name="opened_on" type="date" max={today} defaultValue={oldestOpened ?? ""} required aria-label="Opened on" className={fieldClass} />
                  <Button type="submit" variant="outline" className="h-11">Save</Button>
                </div>
              </form>
            )}
            {steps.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {doneCount === checks.length ? "Everything on your checklist is done. Applying is your decision." : "Nothing to do right now. Your steps show up as statement and closing dates get close."}
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {steps.map((x) => (
                  <li key={x.title} className="flex flex-col gap-0.5 rounded-2xl bg-muted px-3 py-2">
                    <p className="text-sm font-medium">{x.title}</p>
                    <p className="text-xs text-muted-foreground">{x.detail}</p>
                    {x.when && (
                      <p className={cn("text-xs", x.urgent ? "font-medium text-destructive" : "text-muted-foreground")}>
                        {formatShortDate(x.when)} · {daysBetween(today, x.when) <= 0 ? "now" : `in ${daysBetween(today, x.when)} days`}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Choose your goal card above and the steps appear here.</p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Credit score</h2>
        {latest ? (
          <div className="flex items-baseline gap-3 rounded-2xl bg-card shadow-sm p-4">
            <p className="text-3xl font-semibold tabular-nums">{latest.score}</p>
            <p className="text-sm text-muted-foreground">
              {formatShortDate(latest.scored_on)}
              {latest.source && ` · ${latest.source}`}
              {previous && (
                <span className={cn("ml-1 font-medium", latest.score < previous.score ? "text-destructive" : "text-foreground")}>
                  {latest.score >= previous.score ? "+" : ""}
                  {latest.score - previous.score} since {formatShortDate(previous.scored_on)}
                </span>
              )}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Check your score once a month (free in the Chase app under Credit Journey, or Credit Karma) and add it here.</p>
        )}
        {latest && s.credit_target_score && (
          <div className="flex flex-col gap-1.5">
            <div className="h-3 rounded-full bg-muted" aria-hidden>
              <div className="h-3 rounded-full bg-primary" style={{ width: `${Math.min(100, ((latest.score - 300) / (s.credit_target_score - 300 || 1)) * 100)}%` }} />
            </div>
            <p className="text-sm text-muted-foreground">
              {latest.score >= s.credit_target_score ? `You reached your target of ${s.credit_target_score}.` : `${s.credit_target_score - latest.score} points to your target of ${s.credit_target_score}.`}
            </p>
          </div>
        )}
        <ScoreChart points={[...scores.data!].reverse().map((x) => ({ date: formatShortDate(x.scored_on), score: x.score }))} />
        <ScoreForm today={today} />
      </section>

      <details className="rounded-2xl bg-card p-4 shadow-sm">
        <summary className="cursor-pointer text-sm font-medium">My habits: {doneCount} of {checks.length} on track</summary>
        <div className="mt-3 flex flex-col gap-3">
        <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
          {checks.map((c) => (
            <CheckRow key={c.label} check={c} />
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          You set these targets yourself. Banks don&apos;t publish exactly what they approve, so this tracks good habits, not approval.
        </p>
        <TargetsForm targetScore={s.credit_target_score} utilTarget={s.credit_util_target} monthsOpen={s.credit_months_open} />
        </div>
      </details>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Other cards I add myself</h2>
        {rewards.length === 0 ? (
          <p className="text-sm text-muted-foreground">Add your current card&apos;s rewards, copied from its issuer&apos;s page, to compare it with your goal.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {rewards.map(({ p, r }) => {
              const stale = p.verified_on && (Date.parse(today) - Date.parse(p.verified_on)) / 86_400_000 > 90;
              const vsCurrent = p.role === "target" && myNet !== null ? r.net - myNet : null;
              return (
                <li key={p.id} className="flex flex-col gap-2 rounded-2xl bg-card shadow-sm p-4">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{p.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {p.role === "current" ? "My card now" : "My goal card"} · {formatMoney(p.annual_fee)} a year · {p.base_rate}% on everything
                        {asProfile(p).rates.map((x) => ` · ${x.rate}% ${catName(x.category_id)}`).join("")}
                      </p>
                    </div>
                    <form action={deleteCard}>
                      <input type="hidden" name="id" value={p.id} />
                      <ConfirmButton message={`Delete ${p.name}?`} variant="ghost" size="sm" aria-label={`Delete ${p.name}`}>✕</ConfirmButton>
                    </form>
                  </div>
                  <p className="text-sm tabular-nums">
                    On my spending: {formatMoney(r.back)} back − {formatMoney(r.fee)} fee ={" "}
                    <span className={cn("font-semibold", r.net < 0 && "text-destructive")}>{formatMoney(r.net)} a year</span>
                    {vsCurrent !== null && (
                      <span className={cn("block text-xs", vsCurrent < 0 ? "text-destructive" : "text-muted-foreground")}>
                        {vsCurrent >= 0 ? `${formatMoney(vsCurrent)} more` : `${formatMoney(-vsCurrent)} less`} than my card now
                      </span>
                    )}
                  </p>
                  <p className={cn("text-xs", stale ? "text-destructive" : "text-muted-foreground")}>
                    {p.verified_on ? `Details checked ${formatShortDate(p.verified_on)}` : "Details not dated"}
                    {stale && " · over 90 days ago, check again: terms change"}
                    {p.url && (
                      <>
                        {" · "}
                        <a href={p.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">issuer&apos;s page</a>
                      </>
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">
          Math on your average spending of the last {monthsUsed} {monthsUsed === 1 ? "month" : "months"} × 12. Rewards caps, sign-up bonuses and
          interest aren&apos;t included: read the issuer&apos;s terms.
        </p>
        <details className="rounded-2xl bg-card shadow-sm p-4">
          <summary className="cursor-pointer text-sm font-medium">Add a card</summary>
          <div className="mt-3">
            <CardForm categories={categories.data!} today={today} />
          </div>
        </details>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Reminders</h2>
        {reminders.data!.length > 0 && (
          <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
            {reminders.data!.map((r) => (
              <li key={r.id} className="flex items-center gap-2 p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm">{r.title}</p>
                  <p className={cn("text-xs", r.remind_on <= today ? "font-medium text-foreground" : "text-muted-foreground")}>{formatShortDate(r.remind_on)}, {r.remind_on.slice(0, 4)}</p>
                </div>
                <form action={reminderDone}>
                  <input type="hidden" name="id" value={r.id} />
                  <Button type="submit" variant="outline" size="sm">Done</Button>
                </form>
                <form action={reminderDone}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="delete" value="1" />
                  <ConfirmButton message={`Delete the reminder ${r.title}?`} variant="ghost" size="sm" aria-label={`Delete ${r.title}`}>✕</ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
        )}
        <ReminderForm today={addDays(today, 1)} />
      </section>

      <p className="text-xs text-muted-foreground">
        Money Coach explains how credit works and does math about cards you choose. Its picks come only from that math, it
        isn&apos;t a licensed advisor, and it can&apos;t know if a bank will approve you. Applying for a card is your decision.
      </p>
    </div>
  );
}

function CheckRow({ check: c }: { check: Check }) {
  return (
    <li className="flex items-center gap-3 p-3">
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
          c.ok === true ? "bg-foreground text-background" : c.ok === false ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"
        )}
        aria-label={c.ok === true ? "Done" : c.ok === false ? "Not yet" : "Unknown"}
      >
        {c.ok === true ? "✓" : c.ok === false ? "✕" : "?"}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm">{c.label}</p>
        <p className="text-xs text-muted-foreground">{c.detail}</p>
      </div>
    </li>
  );
}
