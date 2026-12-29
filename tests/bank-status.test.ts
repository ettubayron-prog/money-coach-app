import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const mocks = vi.hoisted(() => ({
  connections: [] as { id: string; institution_name: string; last_synced_at: string | null; last_error: string | null }[],
  sendEmail: vi.fn<(to: string, email: { text: string }) => Promise<{ sent: boolean }>>(async () => ({ sent: true })),
  syncBank: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("next/cache", () => ({ refresh: mocks.refresh }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getClaims: async () => ({ data: { claims: { sub: "user" } } }) } }) }));
vi.mock("@/lib/bank-sync", () => ({ listConnections: async () => mocks.connections, syncBank: mocks.syncBank, connectBank: vi.fn(), disconnectBank: vi.fn() }));
vi.mock("@/lib/plaid", () => ({ plaidConfigured: () => true, plaidEnv: () => "sandbox", createLinkToken: vi.fn(), sandboxPublicToken: vi.fn() }));
vi.mock("@/lib/email", async (original) => ({ ...(await original<typeof import("../lib/email")>()), sendEmail: mocks.sendEmail }));

import { BankStatus } from "../components/bank-status";
import { runPaymentAlerts } from "../lib/alerts";
import { syncIfStale } from "../app/(app)/bank/actions";

const now = Date.parse("2027-01-10T12:00:00Z");
const hoursAgo = (h: number) => new Date(now - h * 3600_000).toISOString();
const bank = (last_synced_at: string | null, last_error: string | null = null) => ({ id: "c1", institution_name: "Test Bank", last_synced_at, last_error });
const render = (c: ReturnType<typeof bank>[]) => renderToStaticMarkup(createElement(BankStatus, { connections: c, now }));

describe("sync status on Home", () => {
  it("shows the time, and warns after a failure or 30 hours without a sync", () => {
    expect(render([bank(hoursAgo(2))])).toContain("Updated Jan 10");
    expect(render([bank(hoursAgo(2))])).not.toContain("syncing");
    for (const broken of [bank(hoursAgo(2), "fake sync error"), bank(hoursAgo(31)), bank(null)]) expect(render([broken])).toContain('href="/bank"');
    expect(render([bank(hoursAgo(29))])).not.toContain("syncing");
    expect(render([])).toBe("");
  });
});

// A database with nothing in it, except the memory of which alerts were sent.
function emptyDatabase() {
  const sent: { alert_key: string }[] = [];
  const query = (table: string): object =>
    new Proxy({}, {
      get(_, method) {
        if (method === "then") return (done: (r: object) => void) => done({ data: table === "alerts_sent" ? sent : [], error: null });
        if (method === "insert") return (rows: { alert_key: string }[]) => (sent.push(...rows), query(table));
        return () => query(table);
      },
    });
  return { from: query } as unknown as Parameters<typeof runPaymentAlerts>[0];
}

describe("daily email", () => {
  it("says once per failure that the bank stopped syncing, even with nothing else to send", async () => {
    vi.useFakeTimers({ now });
    const db = emptyDatabase();
    const run = () => runPaymentAlerts(db, "user", "me@example.test", "2027-01-10", { dryRun: false });
    mocks.connections = [bank(hoursAgo(3), "fake sync error access-sandbox-secret")];
    expect((await run()).alerts).toBe(1);
    expect((await run()).alerts).toBe(0);
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    const { text } = mocks.sendEmail.mock.calls[0][1];
    expect(text).toContain("Test Bank isn't syncing");
    expect(text).not.toContain("access-sandbox"); // the raw error stays out
    mocks.connections = [bank(hoursAgo(1), "fake sync error")]; // it worked again, then broke again
    expect((await run()).alerts).toBe(1);
    vi.useRealTimers();
  });
});

describe("syncIfStale", () => {
  beforeEach(() => mocks.refresh.mockClear());

  it("refreshes after a sync even with no new transactions, so balances, time and warning update", async () => {
    mocks.connections = [bank(null)];
    mocks.syncBank.mockResolvedValue({ saved: 0, skipped: 0, errors: ["fake sync error"] });
    await syncIfStale();
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });
  it("does nothing when the last sync is recent", async () => {
    mocks.connections = [bank(new Date().toISOString())];
    await syncIfStale();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});
