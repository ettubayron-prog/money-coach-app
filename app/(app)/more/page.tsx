import { DEMO } from "@/lib/demo-mode";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Banknote, CalendarDays, CreditCard, Gauge, Landmark, Languages, Lightbulb, ListChecks,
  PieChart, PiggyBank, ChartColumn, Repeat, Settings, Upload, Wallet, type LucideIcon,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";

async function signOut() {
  "use server";
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// One soft color per group so the screen reads at a glance. No descriptions: the page itself explains.
const groups: { title: string; tint: string; links: { href: string; label: string; icon: LucideIcon }[] }[] = [
  {
    title: "Money",
    tint: "bg-muted text-foreground",
    links: [
      { href: "/insights", label: "Insights", icon: ChartColumn },
      { href: "/calendar", label: "Calendar", icon: CalendarDays },
      { href: "/goals", label: "Savings goals", icon: PiggyBank },
      { href: "/categories", label: "Budgets", icon: PieChart },
      { href: "/paychecks", label: "Paychecks", icon: Banknote },
      { href: "/subscriptions", label: "Subscriptions", icon: Repeat },
      { href: "/savings", label: "Savings ideas", icon: Lightbulb },
    ],
  },
  {
    title: "Cards and credit",
    tint: "bg-muted text-foreground",
    links: [
      { href: "/card", label: "Credit card", icon: CreditCard },
      { href: "/credit", label: "Credit goals", icon: Gauge },
    ],
  },
  {
    title: "Accounts and data",
    tint: "bg-muted text-foreground",
    links: [
      { href: "/accounts", label: "Accounts", icon: Wallet },
      { href: "/bank", label: "Bank sync", icon: Landmark },
      { href: "/import", label: "Import", icon: Upload },
      { href: "/rules", label: "Rules", icon: ListChecks },
    ],
  },
  {
    title: "Help",
    tint: "bg-muted text-foreground",
    links: [
      { href: "/glossary", label: "Money words", icon: Languages },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

export default function MorePage() {
  return (
    <div className="flex flex-col gap-7">
      <h1 className="screen-title">More</h1>
      {groups.map((g) => (
        <section key={g.title} className="flex flex-col gap-3">
          <h2 className="section-label">{g.title}</h2>
          <ul className="grid grid-cols-2 gap-3">
            {g.links.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="flex h-full flex-col gap-4 rounded-3xl bg-card p-4 shadow-sm transition active:scale-[0.97]"
                >
                  <span className={`flex size-12 items-center justify-center rounded-2xl ${g.tint}`}>
                    <Icon className="size-6" aria-hidden />
                  </span>
                  <span className="text-base font-medium leading-tight">{label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!DEMO && <form action={signOut}>
        <Button type="submit" variant="outline" className="h-11 w-full text-base">
          Log out
        </Button>
      </form>}
    </div>
  );
}
