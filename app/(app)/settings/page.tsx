import { DEMO } from "@/lib/demo-mode";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import { todayNY } from "@/lib/dates";
import { shiftMonth } from "@/lib/budget";
import { emailConfigured } from "@/lib/email-send";
import { PageHeader, Loading } from "@/components/page-header";
import { EmailTools, SettingsForm } from "./settings-forms";
import { ThemeToggle } from "./theme-toggle";

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" back="/more" />
      <div className="mb-6">
        <ThemeToggle />
      </div>
      <Suspense fallback={<Loading />}>
        <Settings />
      </Suspense>
    </>
  );
}

const FEATURE_LABEL: Record<string, string> = {
  quick_entry: "One-line entry",
  pdf_import: "PDF statements",
  categorize: "Sorting purchases",
  goal_suggestions: "Goal ideas",
  weekly_report: "Weekly report",
};

// Months follow New York time: "2026-11" → that month's start/end as UTC instants.
function nyMonthStart(ym: string) {
  // Midnight in New York is 04:00 or 05:00 UTC; 05:00 is safe for both (an hour of overlap at most).
  return `${ym}-01T05:00:00Z`;
}

async function Settings() {
  const supabase = await createClient();
  const today = todayNY();
  const ym = today.slice(0, 7);
  const [{ data: claims }, settings, usage] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.from("user_settings").select("hourly_rate, take_home_percent, alert_email").single(),
    supabase.from("ai_usage").select("feature, cost_usd, created_at").gte("created_at", nyMonthStart(shiftMonth(ym, -1))),
  ]);
  if (settings.error) throw settings.error;
  if (usage.error) throw usage.error;

  const thisMonthStart = nyMonthStart(ym);
  const thisMonth = usage.data.filter((u) => u.created_at >= thisMonthStart);
  const lastMonth = usage.data.filter((u) => u.created_at < thisMonthStart);
  const sum = (rows: { cost_usd: number }[]) => rows.reduce((s, r) => s + r.cost_usd, 0);
  const byFeature = new Map<string, { cost: number; calls: number }>();
  for (const u of thisMonth) {
    const f = byFeature.get(u.feature) ?? { cost: 0, calls: 0 };
    byFeature.set(u.feature, { cost: f.cost + u.cost_usd, calls: f.calls + 1 });
  }
  const loginEmail = String(claims?.claims.email ?? "");
  const defaultEmail = process.env.ALERT_EMAIL_TO || loginEmail;
  const canSend = emailConfigured();

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">AI cost (estimated)</h2>
        <div className="flex items-baseline justify-between rounded-2xl bg-card shadow-sm p-4">
          <p className="text-sm text-muted-foreground">This month</p>
          <p className="text-lg font-semibold tabular-nums">{money4(sum(thisMonth))}</p>
        </div>
        {byFeature.size > 0 && (
          <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm text-sm">
            {[...byFeature].sort((a, b) => b[1].cost - a[1].cost).map(([feature, f]) => (
              <li key={feature} className="flex justify-between gap-3 p-3">
                <span>
                  {FEATURE_LABEL[feature] ?? feature} <span className="text-muted-foreground">· {f.calls} {f.calls === 1 ? "use" : "uses"}</span>
                </span>
                <span className="tabular-nums">{money4(f.cost)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">
          Last month: {money4(sum(lastMonth))}. Estimated from the tokens each call used and Anthropic&apos;s prices; your real bill is in the
          Anthropic Console, where the $5 monthly limit protects you.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Pay and email</h2>
        <SettingsForm
          hourlyRate={settings.data.hourly_rate}
          takeHome={settings.data.take_home_percent}
          alertEmail={settings.data.alert_email}
          defaultEmail={defaultEmail}
        />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Email alerts</h2>
        <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
          <li>Every day at 8 am: payments due in 7 and 2 days, your card&apos;s due date, and a heads-up 3 days before the card closes if over 30% is used.</li>
          <li>Sundays at 8 pm: your weekly report.</li>
        </ul>
        <p className="text-sm">
          {canSend ? (
            <>Emails are on.</>
          ) : (
            <span className="text-destructive">{DEMO ? "Emails are off in the demo. Previews still work." : "Emails are off: RESEND_API_KEY isn’t set yet. Previews still work."}</span>
          )}
        </p>
        <EmailTools canSend={canSend} />
      </section>
    </div>
  );
}

// Tiny amounts need more than 2 decimals: $0.0102.
function money4(n: number) {
  return n > 0 && n < 1 ? `$${n.toFixed(4)}` : formatMoney(n);
}
