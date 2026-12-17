"use client";

import { useActionState, useState, useTransition } from "react";
import { previewAlerts, previewWeekly, saveSettings, sendTestEmail, type Preview } from "./actions";
import { Field, FormMessage, fieldClass, type ActionState } from "@/components/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function SettingsForm({ hourlyRate, takeHome, alertEmail, defaultEmail }: { hourlyRate: number; takeHome: number; alertEmail: string | null; defaultEmail: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveSettings, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Hourly rate ($)" htmlFor="rate">
          <Input id="rate" name="hourly_rate" type="number" step="0.01" min="0.01" inputMode="decimal" defaultValue={hourlyRate} className={fieldClass} />
        </Field>
        <Field label="Take-home %" htmlFor="takehome" hint="Updates itself after 2 real paychecks">
          <Input id="takehome" name="take_home_percent" type="number" step="0.01" min="1" max="100" inputMode="decimal" defaultValue={takeHome} className={fieldClass} />
        </Field>
      </div>
      <Field label="Send alerts to" htmlFor="alert_email" hint={`Leave blank to use ${defaultEmail}`}>
        <Input id="alert_email" name="alert_email" type="email" defaultValue={alertEmail ?? ""} placeholder={defaultEmail} className={fieldClass} />
      </Field>
      <Button type="submit" disabled={pending} className="h-11 text-base">
        {pending ? "Saving…" : "Save"}
      </Button>
      <FormMessage state={state} />
    </form>
  );
}

export function EmailTools({ canSend }: { canSend: boolean }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState<ActionState>(null);
  const [busy, startTransition] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" disabled={busy} onClick={() => startTransition(async () => setPreview(await previewAlerts()))} className="h-11 text-base">
          Preview alerts
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => startTransition(async () => setPreview(await previewWeekly()))} className="h-11 text-base">
          {busy ? "Working…" : "Preview weekly"}
        </Button>
      </div>
      {canSend && (
        <Button variant="outline" disabled={busy} onClick={() => startTransition(async () => setMessage(await sendTestEmail()))} className="h-11 text-base">
          Send a test email
        </Button>
      )}
      <FormMessage state={message} />
      {preview && !preview.ok && <p className="text-sm text-muted-foreground">{preview.message}</p>}
      {preview?.ok && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-muted-foreground">
            {preview.note} Subject: <span className="text-foreground">{preview.subject}</span>
          </p>
          {/* The email exactly as it would arrive, in a sandboxed frame. */}
          <iframe title="Email preview" srcDoc={preview.html} sandbox="" className="h-[28rem] w-full rounded-xl border bg-white" />
        </div>
      )}
    </div>
  );
}
