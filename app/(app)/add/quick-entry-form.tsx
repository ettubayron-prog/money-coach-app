"use client";

import { useActionState } from "react";
import { quickEntry } from "./quick-actions";
import { FormMessage, type ActionState } from "@/components/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function QuickEntryForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(quickEntry, null);
  return (
    <form action={action} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input
          name="text"
          placeholder="12 chipotle credit · got paid 26 hours"
          aria-label="Quick entry"
          autoComplete="off"
          enterKeyHint="send"
          className="h-11 text-base"
        />
        <Button type="submit" disabled={pending} className="h-11 px-4 text-base">
          {pending ? "…" : "Go"}
        </Button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
