import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export function PageHeader({ title, back, action }: { title: string; back?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      {back && (
        <Link href={back} aria-label="Back" className="-ml-2 p-2 text-muted-foreground">
          <ChevronLeft className="size-5" />
        </Link>
      )}
      <h1 className="flex-1 text-2xl font-semibold">{title}</h1>
      {action}
    </div>
  );
}

export function Loading() {
  return (
    <div className="flex flex-col gap-3 motion-safe:animate-pulse" role="status">
      <span className="sr-only">Loading…</span>
      <div className="h-40 rounded-3xl bg-card" />
      <div className="h-20 rounded-2xl bg-card" />
      <div className="h-20 rounded-2xl bg-card" />
    </div>
  );
}
