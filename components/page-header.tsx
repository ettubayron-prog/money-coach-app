import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export function PageHeader({ title, back, action }: { title: string; back?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      {back && (
        <Link href={back} aria-label="Back" className="-ml-3 flex size-11 items-center justify-center text-muted-foreground">
          <ChevronLeft className="size-5" />
        </Link>
      )}
      <h1 className="flex-1 screen-title">{title}</h1>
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
