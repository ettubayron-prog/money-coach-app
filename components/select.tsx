"use client";

import * as React from "react";
import { Select as Base } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

// Takes <option> children like a plain select, but draws its own list so long
// labels are never cut off.
export function Select({ children, className, id, name, value, defaultValue, onChange, required, disabled, "aria-label": label }: {
  children: React.ReactNode;
  className?: string;
  id?: string;
  name?: string;
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  "aria-label"?: string;
}) {
  const items = React.Children.toArray(children)
    .filter((c): c is React.ReactElement<React.ComponentProps<"option">> => React.isValidElement(c))
    .map((c) => ({ value: String(c.props.value ?? ""), label: c.props.children }));
  return (
    <Base.Root
      items={items}
      name={name}
      value={value === undefined ? undefined : String(value)}
      defaultValue={value === undefined ? String(defaultValue ?? items[0]?.value ?? "") : undefined}
      onValueChange={(v) => onChange?.(String(v ?? ""))}
      required={required}
      disabled={disabled}
    >
      <Base.Trigger
        id={id}
        aria-label={label}
        className={cn(
          "flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-input bg-card px-3 py-2 text-left text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
          className
        )}
      >
        <Base.Value className="min-w-0 flex-1" />
        <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden />
      </Base.Trigger>
      <Base.Portal>
        <Base.Positioner className="z-50" sideOffset={4} alignItemWithTrigger={false}>
          <Base.Popup className="max-h-[min(20rem,var(--available-height))] min-w-[var(--anchor-width)] max-w-[var(--available-width)] overflow-y-auto rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg">
            {items.map((item) => (
              <Base.Item key={item.value} value={item.value} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-base outline-none data-highlighted:bg-muted">
                <Base.ItemText className="flex-1">{item.label}</Base.ItemText>
                <Base.ItemIndicator>
                  <Check className="size-4" aria-hidden />
                </Base.ItemIndicator>
              </Base.Item>
            ))}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
