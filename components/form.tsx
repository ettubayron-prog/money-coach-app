import * as React from "react";
import { Label } from "@/components/ui/label";

// Small shared form pieces, sized for thumbs: 44px tall, 16px text
// (16px stops iPhones from zooming in when you tap a field).

export const fieldClass = "h-11 text-base";

export function Field({ label, htmlFor, hint, children }: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function FormMessage({ state }: { state: { ok: boolean; message: string } | null }) {
  if (!state) return null;
  return (
    <p role="status" className={state.ok ? "text-sm text-muted-foreground" : "text-sm text-warning"}>
      {state.message}
    </p>
  );
}

export type ActionState = { ok: boolean; message: string } | null;
