export type SyncState = { last_synced_at: string | null; last_error: string | null };

// The last sync failed, or none has worked in 30 hours: the numbers may be old.
// The daily cron can start at any minute of its hour, so 24 would cry wolf.
export const syncProblem = (c: SyncState, now = Date.now()) => Boolean(c.last_error) || !c.last_synced_at || now - Date.parse(c.last_synced_at) > 30 * 3600_000;
