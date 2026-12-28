export type SyncState = { last_synced_at: string | null; last_error: string | null };

// The last sync failed, or none has worked in over a day: the numbers may be old.
export const syncProblem = (c: SyncState, now = Date.now()) => Boolean(c.last_error) || !c.last_synced_at || now - Date.parse(c.last_synced_at) > 24 * 3600_000;
