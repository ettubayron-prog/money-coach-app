// Stands in for lib/bank-sync.ts: the demo never connects a bank.
export type SyncResult = { saved: number; errors: string[] };
type Connection = { id: string; institution_name: string; last_synced_at: string | null; last_error: string | null; account_map: Record<string, { account_id: string }> };

const off = async (): Promise<never> => {
  throw new Error("Bank sync is off in the demo.");
};
export const listConnections = async (userId: string): Promise<Connection[]> => (void userId, []);
export const connectBank: (supabase: unknown, userId: string, token: string) => Promise<{ institution: string; accounts: number; saved: number; errors: string[] }> = off;
export const syncBank: (supabase: unknown, userId: string) => Promise<SyncResult> = off;
export const disconnectBank: (userId: string, connectionId: string) => Promise<void> = off;
