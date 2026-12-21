"use client";

import { useActionState } from "react";
import { formatDay } from "@/lib/dates";
import { addReminder } from "./credit/actions";

export function RemindButton({ title, date }: { title: string; date: string }) {
  const [state, action, pending] = useActionState(addReminder, null);
  if (state?.ok) return <p role="status">{state.message}</p>;
  return (
    <form action={action}>
      <input type="hidden" name="title" value={title.slice(0, 120)} />
      <input type="hidden" name="remind_on" value={date} />
      <button type="submit" disabled={pending} className="h-11 rounded-xl border border-warning/40 px-4 font-semibold disabled:opacity-50">
        Remind me {formatDay(date).split(",")[0]}
      </button>
      {state && <p role="status">{state.message}</p>}
    </form>
  );
}
