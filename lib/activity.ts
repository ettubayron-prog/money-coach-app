// The Activity screen's filters, read from the address bar. Everything is
// checked here because it ends up inside a database query.
import { shiftMonth } from "./budget";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseFilters(params: Record<string, string | string[] | undefined>) {
  const get = (key: string) => String(params[key] ?? "").trim();
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(get("month")) ? get("month") : "";
  const [date, id] = get("before").split("_");
  return {
    q: get("q").slice(0, 50),
    month,
    range: month ? { from: `${month}-01`, to: `${shiftMonth(month, 1)}-01` } : null,
    account: UUID.test(get("account")) ? get("account") : "",
    category: UUID.test(get("category")) ? get("category") : "",
    // "Load older": everything after this row, newest first.
    before: /^\d{4}-\d{2}-\d{2}$/.test(date ?? "") && UUID.test(id ?? "") ? { date, id } : null,
  };
}

export const olderThan = (row: { date: string; id: string }) => `date.lt.${row.date},and(date.eq.${row.date},id.lt.${row.id})`;
