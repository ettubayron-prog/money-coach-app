"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlignLeft, CalendarDays, House, Menu, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/", label: "Home", icon: House },
  { href: "/transactions", label: "Activity", icon: AlignLeft },
  { href: "/add", label: "Add", icon: Plus },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/more", label: "More", icon: Menu },
];

// Reads the current address to highlight the active tab.
export function BottomNav() {
  return <NavBar pathname={usePathname()} />;
}

// Same bar with no tab highlighted, shown for an instant while the address loads.
export function NavBar({ pathname }: { pathname: string }) {
  // Review is reached from Home; every other screen without its own tab lives under More.
  const current = pathname === "/review" ? "/" : (tabs.find((t) => t.href !== "/" && pathname.startsWith(t.href))?.href ?? (pathname === "/" ? "/" : pathname && "/more"));
  return (
    <nav className="fixed inset-x-0 bottom-0 border-t bg-card pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-md">
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = current === href;
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                // The other tabs show their own name.
                aria-label={href === "/add" ? label : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-xs",
                  active ? "font-semibold text-primary" : "text-muted-foreground"
                )}
              >
                {href === "/add" ? (
                  <span className={cn("flex size-13 items-center justify-center rounded-2xl text-background", active ? "bg-primary text-primary-foreground" : "bg-foreground")}>
                    <Icon className="size-6" aria-hidden />
                  </span>
                ) : (
                  <>
                    <Icon className="size-5" aria-hidden />
                    {/* "More" alone says nothing to search engines or screen readers. */}
                    <span>
                      {label}
                      {href === "/more" && <span className="sr-only"> options</span>}
                    </span>
                  </>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
