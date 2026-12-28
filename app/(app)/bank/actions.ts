"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { connectBank, disconnectBank, listConnections, syncBank } from "@/lib/bank-sync";
import { createLinkToken, plaidEnv, sandboxPublicToken } from "@/lib/plaid";

type Result = { ok: boolean; message: string };

async function me() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) throw new Error("Log in again.");
  return { supabase, userId };
}

const fail = (e: unknown): Result => ({ ok: false, message: e instanceof Error ? e.message : "Something went wrong." });

// Step 1 of connecting: a one-time token that opens Plaid's window.
export async function linkToken(): Promise<{ ok: true; token: string } | Result> {
  try {
    const { userId } = await me();
    return { ok: true, token: (await createLinkToken(userId)).link_token };
  } catch (e) {
    return fail(e);
  }
}

function connectedMessage(r: Awaited<ReturnType<typeof connectBank>>) {
  return `Connected ${r.institution} (${r.accounts} accounts). ${r.saved} new transactions saved.${r.errors.length ? ` ${r.errors.join(" ")}` : ""}`;
}

// Step 2: Plaid's window gave us a public token.
export async function finishConnect(publicToken: string): Promise<Result> {
  try {
    const { supabase, userId } = await me();
    const r = await connectBank(supabase, userId, z.string().min(10).parse(publicToken));
    refresh();
    return { ok: true, message: connectedMessage(r) };
  } catch (e) {
    return fail(e);
  }
}

// Sandbox only: connect Plaid's fake bank without opening the window.
export async function connectTestBank(): Promise<Result> {
  if (plaidEnv() !== "sandbox") return { ok: false, message: "Only in sandbox mode." };
  try {
    const { supabase, userId } = await me();
    const { public_token } = await sandboxPublicToken();
    const r = await connectBank(supabase, userId, public_token);
    refresh();
    return { ok: true, message: connectedMessage(r) };
  } catch (e) {
    return fail(e);
  }
}

export async function syncNow(): Promise<Result> {
  try {
    const { supabase, userId } = await me();
    const r = await syncBank(supabase, userId);
    refresh();
    if (r.errors.length) return { ok: false, message: r.errors.join(" ") };
    return { ok: true, message: r.saved ? `${r.saved} new transactions saved.` : "Up to date. Nothing new." };
  } catch (e) {
    return fail(e);
  }
}

// Called quietly when Home opens: sync if the last one was over 6 hours ago.
export async function syncIfStale(): Promise<number> {
  try {
    const { supabase, userId } = await me();
    const connections = await listConnections(userId);
    const stale = connections.some((c) => !c.last_synced_at || Date.now() - Date.parse(c.last_synced_at) > 6 * 3600_000);
    if (!stale) return 0;
    const r = await syncBank(supabase, userId);
    // Even with nothing new, the balances, the "Updated" time or the sync warning changed.
    refresh();
    return r.saved;
  } catch {
    return 0;
  }
}

export async function disconnect(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const { userId } = await me();
  await disconnectBank(userId, id.data);
  refresh();
}
