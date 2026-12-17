import { round2 } from "./paycheck-math";

// Every 2 weeks = 26 paychecks a year.
export const PAYCHECKS_PER_YEAR = 26;

// Monthly take-home estimate: average of your last 8 paychecks if you have
// any; otherwise 22.5 hours (the middle of 20–25) at your rate and take-home %.
export function estimatedMonthlyIncome(
  recentNets: number[],
  settings: { hourly_rate: number; take_home_percent: number }
): number {
  const perPaycheck = recentNets.length
    ? recentNets.reduce((a, b) => a + b, 0) / recentNets.length
    : 2 * 22.5 * settings.hourly_rate * (settings.take_home_percent / 100);
  return round2((perPaycheck * PAYCHECKS_PER_YEAR) / 12);
}
