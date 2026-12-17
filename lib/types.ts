import type { Tables } from "./database.types";

export type Account = Tables<"accounts">;
export type Category = Tables<"categories">;
export type Transaction = Tables<"transactions">;
export type Paycheck = Tables<"paychecks">;
export type UserSettings = Tables<"user_settings">;

export const ACCOUNT_TYPES = ["checking", "credit", "savings", "cash"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: "Checking",
  credit: "Credit card",
  savings: "Savings",
  cash: "Cash",
};
