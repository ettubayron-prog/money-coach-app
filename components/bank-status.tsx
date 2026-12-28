import Link from "next/link";
import { syncProblem, type SyncState } from "@/lib/bank-status";
import { TIME_ZONE } from "@/lib/format";

const time = (iso: string) => new Date(iso).toLocaleString("en-US", { timeZone: TIME_ZONE, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function BankStatus({ connections, now }: { connections: SyncState[]; now?: number }) {
  if (!connections.length) return null;
  // With more than one bank, the numbers are only as fresh as the oldest.
  const oldest = connections.flatMap((c) => (c.last_synced_at ? [c.last_synced_at] : [])).sort()[0];
  return (
    <>
      {oldest && <p className="text-xs text-muted-foreground">Updated {time(oldest)}</p>}
      {connections.some((c) => syncProblem(c, now)) && (
        <Link href="/bank" className="flex min-h-11 items-center rounded-2xl bg-warning-bg px-4 py-3 text-sm text-warning underline underline-offset-2">
          Your bank isn&apos;t syncing, so these numbers may be old. Check Bank sync.
        </Link>
      )}
    </>
  );
}
