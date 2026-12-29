import { TIME_ZONE } from "./format";

// Today's date in New York as "YYYY-MM-DD" (not UTC, so late-night
// entries land on the right day).
export function todayNY(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

// "2026-10-20" → "Oct 20"
export function formatShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

// Add days to a "YYYY-MM-DD" date without time-zone surprises.
export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

// "Thu, Dec 24"
export function formatDay(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

// "Saturday, December 19"
export function formatLongDay(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
}

// The hour of the day (0–23) on the clock in New York.
export function hourNY(now = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, hour: "2-digit", hourCycle: "h23" }).format(now));
}
