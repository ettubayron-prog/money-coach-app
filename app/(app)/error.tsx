"use client";

import { Button } from "@/components/ui/button";

// Shown instead of a blank screen if something fails while loading a page.
export default function AppError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="text-sm text-muted-foreground">{error.message}</p>
      <Button onClick={reset} variant="outline" className="h-11 text-base">
        Try again
      </Button>
    </div>
  );
}
