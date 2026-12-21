// What still has to be assigned, in cents so 0.1 + 0.2 can't leave a phantom penny.
export function splitRemainder(total: number, parts: { amount: number }[]): number {
  const cents = (n: number) => Math.round(n * 100);
  return (cents(total) - parts.reduce((sum, p) => sum + cents(p.amount), 0)) / 100;
}
