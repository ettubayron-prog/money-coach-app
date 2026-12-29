"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { resetDemo } from "./reset";

const CODE = "https://github.com/ettubayron-prog/money-coach-app";
const PORTFOLIO = "https://bayroncruz.vercel.app";

// True when the browser refuses cookies, so changes can't be kept.
function cookiesBlocked() {
  try {
    document.cookie = "demo_check=1; SameSite=Lax; path=/";
    const kept = document.cookie.includes("demo_check=1");
    document.cookie = "demo_check=; Max-Age=0; path=/";
    return !kept;
  } catch {
    return true;
  }
}
const never = () => () => {};

export function Banner() {
  const blocked = useSyncExternalStore(never, cookiesBlocked, () => false);
  const [busy, start] = useTransition();
  const [done, setDone] = useState(false);
  const link = "inline-flex min-h-11 items-center px-1.5 underline underline-offset-4";
  return (
    <aside aria-label="About this demo" className="border-b border-divider bg-muted text-foreground">
      <div className="mx-auto flex w-full max-w-md flex-wrap items-center gap-x-2 px-5 text-xs">
        <p className="mr-auto font-semibold">Demo with sample data</p>
        <a className={link} href={CODE}>Code</a>
        <a className={link} href={PORTFOLIO}>Portfolio</a>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            start(async () => {
              await resetDemo();
              setDone(true);
              // Open forms and half-typed values go back to the start too.
              window.location.replace("/");
            })
          }
          className="min-h-11 rounded-lg px-1.5 font-semibold text-primary disabled:opacity-50"
        >
          {busy || done ? "Resetting…" : "Reset demo"}
        </button>
        {blocked && <p role="status" className="w-full pb-2 text-destructive">Your browser blocks cookies, so your changes won&apos;t stick. You can still look around.</p>}
      </div>
    </aside>
  );
}
