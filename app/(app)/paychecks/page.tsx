import { ConfirmButton } from "@/components/confirm-button";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import { formatShortDate, todayNY } from "@/lib/dates";
import { PageHeader, Loading } from "@/components/page-header";
import { PaycheckForm } from "./paycheck-form";
import { removePaycheck } from "./actions";

export default function PaychecksPage() {
  return (
    <>
      <PageHeader title="Paychecks" back="/more" />
      <Suspense fallback={<Loading />}>
        <Paychecks />
      </Suspense>
    </>
  );
}

async function Paychecks() {
  const supabase = await createClient();
  const [accounts, settings, paychecks] = await Promise.all([
    supabase.from("accounts").select("id, name, type").neq("type", "credit").order("created_at").order("name"),
    supabase.from("user_settings").select("hourly_rate, take_home_percent").single(),
    supabase.from("paychecks").select("*").order("pay_date", { ascending: false }).limit(26),
  ]);
  if (accounts.error) throw accounts.error;
  if (settings.error) throw settings.error;
  if (paychecks.error) throw paychecks.error;

  const last8 = paychecks.data.slice(0, 8);
  const avgNet = last8.length ? last8.reduce((s, p) => s + p.net_amount, 0) / last8.length : 0;

  return (
    <div className="flex flex-col gap-8">
      <PaycheckForm
        accounts={accounts.data}
        today={todayNY()}
        hourlyRate={settings.data.hourly_rate}
        takeHomePercent={settings.data.take_home_percent}
      />

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-medium">History</h2>
          {last8.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Avg take-home (last {last8.length}): <span className="font-medium text-foreground">{formatMoney(avgNet)}</span>
            </p>
          )}
        </div>
        {paychecks.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">No paychecks yet.</p>
        ) : (
          <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
            {paychecks.data.map((p) => (
              <li key={p.id} className="flex items-center gap-3 p-3">
                <div className="flex-1">
                  <p className="text-sm font-medium">{formatShortDate(p.pay_date)} · {p.hours_worked} h</p>
                  <p className="text-xs text-muted-foreground">
                    Gross {formatMoney(p.gross_amount)}
                    {p.net_is_estimated && " · net estimated"}
                  </p>
                </div>
                <p className="font-medium tabular-nums">{formatMoney(p.net_amount)}</p>
                <form action={removePaycheck}>
                  <input type="hidden" name="id" value={p.id} />
                  <ConfirmButton message="Delete this paycheck?" variant="ghost" size="sm" aria-label="Delete paycheck">✕</ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">
          Take-home default: {settings.data.take_home_percent}%. It switches to your real average after 2 paychecks with real net amounts.
        </p>
      </section>
    </div>
  );
}
