// Pure paycheck math, kept separate so it's easy to read and test.

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function grossPay(hours: number, hourlyRate: number): number {
  return round2(hours * hourlyRate);
}

// Real net from the pay stub wins; otherwise estimate with take-home %.
export function netPay(gross: number, takeHomePercent: number, realNet?: number | null) {
  if (realNet && realNet > 0) return { net: round2(realNet), estimated: false };
  return { net: round2((gross * takeHomePercent) / 100), estimated: true };
}

// Bank descriptions that mean "your employer paid you".
export const PAYROLL_DEPOSIT = /PAYROLL|DIRECT DEP|DIR DEP|PAYCHECK|SALARY|DAILYPAY/i;

export function daysBetween(a: string, b: string): number {
  return Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
}

// A logged paycheck and a bank deposit are the same money when they're
// within 3 days and 20% of each other. The 20% covers an estimated net
// (82% of gross) next to the real one from the bank (often 84–88%).
export function isSamePaycheck(a: { date: string; amount: number }, b: { date: string; amount: number }): boolean {
  if (daysBetween(a.date, b.date) > 3) return false;
  return Math.abs(a.amount - b.amount) <= 0.2 * Math.max(a.amount, b.amount);
}

// Average take-home % from paychecks with real net amounts.
// Returns null until there are at least 2, so the 82% default stays.
export function learnedTakeHomePercent(
  paychecks: { gross_amount: number; net_amount: number; net_is_estimated: boolean }[]
): number | null {
  const real = paychecks.filter((p) => !p.net_is_estimated && p.gross_amount > 0);
  if (real.length < 2) return null;
  const avg = real.reduce((sum, p) => sum + p.net_amount / p.gross_amount, 0) / real.length;
  return round2(avg * 100);
}
