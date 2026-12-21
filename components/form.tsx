import * as React from "react";
import { Label } from "@/components/ui/label";
import { SuccessCheck } from "@/components/success-check";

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

export function FormMessage({ state, check }: { state: { ok: boolean; message: string } | null; check?: boolean }) {
  if (!state) return null;
  return (
    <p role="status" className={state.ok ? "flex items-center gap-2 text-sm text-muted-foreground" : "text-sm text-warning"}>
      {check && state.ok && <SuccessCheck />}
      {state.message}
    </p>
  );
}

export type ActionState = { ok: boolean; message: string } | null;
