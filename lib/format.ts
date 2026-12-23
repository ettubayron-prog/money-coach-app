export const TIME_ZONE = "America/New_York";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

// 1234.5 → "$1,234.50"; negatives as "-$12.00"
export function formatMoney(amount: number): string {
  return usd.format(amount);
}

// Money coming back to a credit card isn't income: the budget counts it as a refund.
export function typeLabel(type: string, accountType?: string): string {
  return type === "income" && accountType === "credit" ? "refund" : type;
}
