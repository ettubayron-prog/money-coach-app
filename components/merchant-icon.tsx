// The same neutral monogram for every merchant.
export function MerchantIcon({ name, size = 40 }: { name: string; size?: number }) {
  const letter = (name.match(/[A-Za-z0-9]/)?.[0] ?? "?").toUpperCase();
  return (
    <span style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center rounded-xl bg-muted text-sm font-semibold text-foreground" aria-hidden>
      {letter}
    </span>
  );
}
