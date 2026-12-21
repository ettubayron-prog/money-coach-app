import { cn } from "@/lib/utils";
import type { CatalogCard } from "@/lib/card-catalog";

export function CardArt({ card, small }: { card: CatalogCard; small?: boolean }) {
  const frame = cn("aspect-[1.586] w-full overflow-hidden shadow-lg", small ? "rounded-lg" : "rounded-[5%]");
  return (
    <div
      className={cn(frame, "flex flex-col justify-between text-left text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.45)]", small ? "p-2" : "p-4")}
      style={{ background: `linear-gradient(135deg, ${card.colors[0]}, ${card.colors[1]})` }}
    >
      <p className={cn("font-semibold uppercase tracking-wide", small ? "text-[9px]" : "text-xs")}>{card.issuer}</p>
      <span className={cn("rounded-sm bg-gradient-to-br from-amber-100 to-amber-400", small ? "h-3 w-4" : "h-7 w-10 rounded-md")} aria-hidden />
      <p className={cn("font-medium leading-tight", small ? "text-[10px]" : "text-base")}>{card.name.replace(/^(American Express|Bank of America|Capital One|Chase|Discover|Citi|Wells Fargo) /, "")}</p>
    </div>
  );
}
