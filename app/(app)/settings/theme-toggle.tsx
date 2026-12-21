"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

const CHOICES = [
  { value: "", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

const pick = (value: string) => {
  if (value) document.documentElement.dataset.theme = value;
  else delete document.documentElement.dataset.theme;
  try {
    localStorage.theme = value;
  } catch {
    // Private mode: the choice lasts until reload.
  }
  listeners.forEach((fn) => fn());
};

// Saved on this device only; "System" follows the phone's setting.
export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme ?? "", () => "");
  return (
    <div className="flex flex-col gap-2">
      <p className="section-label">Appearance</p>
      <div className="grid grid-cols-3 rounded-2xl bg-muted p-1" role="radiogroup" aria-label="Appearance">
        {CHOICES.map((c) => (
          <button
            key={c.label}
            type="button"
            role="radio"
            aria-checked={theme === c.value}
            onClick={() => pick(c.value)}
            className={cn("h-11 rounded-xl text-sm", theme === c.value ? "bg-card font-medium" : "text-muted-foreground")}
          >
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );
}
