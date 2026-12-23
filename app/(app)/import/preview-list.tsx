"use client";

import { useState } from "react";
import type { PreviewRow } from "@/lib/import/commit";
import { formatMoney, typeLabel } from "@/lib/format";
import { formatShortDate } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const STATUS_LABEL = { new: "New", duplicate: "Already imported", logged: "You logged this" } as const;

// Shows what will happen before anything is saved.
export function PreviewList({ preview, accountType, saving, onSave, onCancel }: {
  preview: PreviewRow[];
  accountType?: string;
  saving: boolean;
  onSave: (includeLogged: boolean) => void;
  onCancel: () => void;
}) {
  const [includeLogged, setIncludeLogged] = useState(false);
  const count = (s: PreviewRow["status"]) => preview.filter((r) => r.status === s).length;
  const toSave = count("new") + (includeLogged ? count("logged") : 0);
  const shown = preview.slice(0, 60);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        <span className="font-medium">{count("new")} new</span>
        {count("duplicate") > 0 && <> · {count("duplicate")} already imported (skipped)</>}
        {count("logged") > 0 && <> · {count("logged")} look like entries you added by hand</>}
      </p>

      {count("logged") > 0 && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={includeLogged} onChange={(e) => setIncludeLogged(e.target.checked)} className="size-4" />
          Save those too (only if they&apos;re really different purchases)
        </label>
      )}

      <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
        {shown.map((r) => (
          <li key={r.unique_hash} className={cn("flex items-center gap-3 p-3", r.status !== "new" && "opacity-50")}>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{r.merchant}</p>
              <p className="truncate text-xs text-muted-foreground">
                {formatShortDate(r.date)} · {typeLabel(r.type, accountType)} ·{" "}
                {r.paycheck
                  ? r.paycheck.estimated
                    ? "Your logged paycheck · bank amount replaces the estimate"
                    : "Your logged paycheck"
                  : STATUS_LABEL[r.status]}
              </p>
            </div>
            <p className="text-sm tabular-nums">
              {r.type === "income" ? "+" : ""}
              {formatMoney(r.amount)}
            </p>
          </li>
        ))}
      </ul>
      {preview.length > shown.length && (
        <p className="text-xs text-muted-foreground">…and {preview.length - shown.length} more.</p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={onCancel} disabled={saving} className="h-11 text-base">Cancel</Button>
        <Button onClick={() => onSave(includeLogged)} disabled={saving || toSave === 0} className="h-11 text-base">
          {saving ? "Saving…" : `Save ${toSave}`}
        </Button>
      </div>
    </div>
  );
}
