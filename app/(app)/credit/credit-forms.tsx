"use client";

import { useActionState } from "react";
import { addCard, addReminder, addScore, saveTargets } from "./actions";
import { Field, FormMessage, fieldClass, type ActionState } from "@/components/form";
import { Select } from "@/components/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function ScoreChart({ points }: { points: { date: string; score: number }[] }) {
  if (points.length < 2) return null;
  const min = Math.min(...points.map((p) => p.score)) - 20;
  const max = Math.max(...points.map((p) => p.score)) + 20;
  const line = points.map((p, i) => `${(i / (points.length - 1)) * 300},${100 - ((p.score - min) / (max - min)) * 100}`).join(" ");
  const first = points[0];
  const last = points[points.length - 1];
  return (
    <figure>
      <svg viewBox="0 0 300 100" preserveAspectRatio="none" className="h-28 w-full" role="img" aria-label={`Credit score from ${first.score} to ${last.score}`}>
        <polyline points={line} fill="none" stroke="var(--primary)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="flex justify-between text-xs text-muted-foreground">
        <span>{first.date}: {first.score}</span>
        <span>{last.date}: {last.score}</span>
      </figcaption>
    </figure>
  );
}

export function ScoreForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addScore, null);
  return (
    <form action={action} className="flex flex-col gap-2">
      <div className="grid grid-cols-3 gap-2">
        <Input name="score" type="number" min="300" max="850" inputMode="numeric" placeholder="Score" aria-label="Score" required className={fieldClass} />
        <Input name="scored_on" type="date" defaultValue={today} aria-label="Date" required className={`${fieldClass} col-span-2`} />
      </div>
      <div className="flex gap-2">
        <Input name="source" placeholder="Where (e.g. Credit Journey)" aria-label="Where you checked it" className={fieldClass} />
        <Button type="submit" variant="outline" disabled={pending} className="h-11 text-base">Add</Button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

export function TargetsForm({ targetScore, utilTarget, monthsOpen }: { targetScore: number | null; utilTarget: number; monthsOpen: number }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveTargets, null);
  return (
    <form action={action} className="flex flex-col gap-2">
      <div className="grid grid-cols-3 gap-2">
        <Field label="Target score" htmlFor="t_score">
          <Input id="t_score" name="credit_target_score" type="number" min="300" max="850" defaultValue={targetScore ?? ""} className={fieldClass} />
        </Field>
        <Field label="Use under %" htmlFor="t_util">
          <Input id="t_util" name="credit_util_target" type="number" min="1" max="100" defaultValue={utilTarget} className={fieldClass} />
        </Field>
        <Field label="Months open" htmlFor="t_months">
          <Input id="t_months" name="credit_months_open" type="number" min="0" max="120" defaultValue={monthsOpen} className={fieldClass} />
        </Field>
      </div>
      <Button type="submit" variant="outline" disabled={pending} className="h-11 text-base">Save my checklist</Button>
      <FormMessage state={state} />
    </form>
  );
}

export function CardForm({ categories, today }: { categories: { id: string; name: string }[]; today: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addCard, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Card name" htmlFor="c_name">
          <Input id="c_name" name="name" required className={fieldClass} />
        </Field>
        <Field label="This is" htmlFor="c_role">
          <Select id="c_role" name="role" defaultValue="target">
            <option value="current">My card now</option>
            <option value="target">My goal card</option>
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Annual fee ($)" htmlFor="c_fee">
          <Input id="c_fee" name="annual_fee" type="number" min="0" step="0.01" inputMode="decimal" placeholder="0" className={fieldClass} />
        </Field>
        <Field label="% back on everything" htmlFor="c_base">
          <Input id="c_base" name="base_rate" type="number" min="0" max="20" step="0.01" inputMode="decimal" placeholder="1" className={fieldClass} />
        </Field>
      </div>
      <details className="rounded-2xl bg-card shadow-sm p-3">
        <summary className="cursor-pointer text-sm">Higher % in some categories (leave blank if not)</summary>
        <div className="mt-3 flex flex-col gap-2">
          {categories.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-sm">
              <span className="flex-1">{c.name}</span>
              <Input name={`rate_${c.id}`} type="number" min="0" max="20" step="0.01" inputMode="decimal" placeholder="%" className="h-10 w-20 text-right text-base" />
            </label>
          ))}
        </div>
      </details>
      <Field label="Issuer's page for this card" htmlFor="c_url">
        <Input id="c_url" name="url" type="url" placeholder="https://" className={fieldClass} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Checked on" htmlFor="c_verified" hint="When you read these terms">
          <Input id="c_verified" name="verified_on" type="date" defaultValue={today} className={fieldClass} />
        </Field>
        <Field label="Opened on" htmlFor="c_opened" hint="Only for your card now">
          <Input id="c_opened" name="opened_on" type="date" className={fieldClass} />
        </Field>
      </div>
      <Button type="submit" disabled={pending} className="h-11 text-base">{pending ? "Adding…" : "Add card"}</Button>
      <FormMessage state={state} />
    </form>
  );
}

export function ReminderForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addReminder, null);
  return (
    <form action={action} className="flex flex-col gap-2">
      <Input name="title" placeholder="e.g. 6 months with my card: I could ask for a higher limit" aria-label="Reminder" required className={fieldClass} />
      <div className="flex gap-2">
        <Input name="remind_on" type="date" defaultValue={today} aria-label="Date" required className={fieldClass} />
        <Button type="submit" variant="outline" disabled={pending} className="h-11 text-base">Add</Button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
