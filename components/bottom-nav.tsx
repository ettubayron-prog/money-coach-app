"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Plus, Receipt, Inbox, Menu } from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/", label: "Home", icon: House },
  { href: "/transactions", label: "Activity", icon: Receipt },
  { href: "/add", label: "Add", icon: Plus },
  { href: "/review", label: "Review", icon: Inbox },
  { href: "/more", label: "More", icon: Menu },
];

// Reads the current address to highlight the active tab.
export function BottomNav({ toReview }: { toReview: number }) {
  return <NavBar pathname={usePathname()} toReview={toReview} />;
}

// Same bar with no tab highlighted, shown for an instant while the address loads.
export function NavBar({ pathname, toReview = 0 }: { pathname: string; toReview?: number }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 rounded-t-3xl bg-card shadow-[0_-2px_12px_rgb(0_0_0/0.06)] pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-md">
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                className={cn(
                  "relative flex h-14 flex-col items-center justify-center gap-0.5 text-xs",
                  active ? "font-semibold text-foreground [&>svg]:text-primary-foreground [&>svg]:rounded-full [&>svg]:bg-primary [&>svg]:p-1 [&>svg]:size-7" : "text-muted-foreground"
                )}
              >
                <Icon className="size-5" aria-hidden />
                {label}
                {href === "/review" && toReview > 0 && (
                  <span className="absolute top-1 left-1/2 ml-1.5 min-w-4 rounded-full bg-destructive px-1 text-center text-[10px] font-semibold text-white">
                    {toReview}
                    <span className="sr-only"> to review</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
