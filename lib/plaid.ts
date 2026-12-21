import "server-only";

// Plaid's API, called directly (https://plaid.com/docs/api/). Read-only:
// Money Coach only asks for "transactions", which can't move money.

const HOSTS = { sandbox: "https://sandbox.plaid.com", production: "https://production.plaid.com" } as const;

export function plaidConfigured() {
  return Boolean(process.env.PLAID_CLIENT_ID && process.env.PLAID_SECRET && process.env.TOKEN_ENCRYPTION_KEY);
}
export function plaidEnv(): keyof typeof HOSTS {
  return process.env.PLAID_ENV === "production" ? "production" : "sandbox";
}

export class PlaidError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

async function call<T>(path: string, body: Record<string, unknown>): Promise<T> {
  if (!plaidConfigured()) throw new PlaidError("NOT_CONFIGURED", "Plaid keys aren't set in .env.local.");
  const res = await fetch(HOSTS[plaidEnv()] + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: process.env.PLAID_CLIENT_ID, secret: process.env.PLAID_SECRET, ...body }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = json.error_code ?? `HTTP_${res.status}`;
    throw new PlaidError(code, json.display_message ?? json.error_message ?? `Plaid error ${code}`);
  }
  return json as T;
}

export type PlaidAccount = {
  account_id: string;
  name: string;
  mask: string | null;
  type: string; // depository, credit, loan, investment…
  subtype: string | null; // checking, savings, credit card…
  balances: { current: number | null; available: number | null; limit: number | null };
};
export type PlaidTransaction = {
  transaction_id: string;
  account_id: string;
  amount: number; // positive = money out
  date: string;
  name: string;
  merchant_name: string | null;
  pending: boolean;
};

// Banks like Chase log you in on their own site (OAuth) and then send you
// back here. Plaid needs that return address, and it must also be listed in
// the Plaid dashboard (Team Settings → API → Allowed redirect URIs). Only an
// https address works, so it's skipped on localhost.
export function oauthRedirectUri(): string | null {
  const app = process.env.NEXT_PUBLIC_APP_URL ?? "";
  return app.startsWith("https://") ? `${app}/bank` : null;
}

export function createLinkToken(userId: string) {
  const redirect = oauthRedirectUri();
  return call<{ link_token: string }>("/link/token/create", {
    user: { client_user_id: userId },
    client_name: "Money Coach",
    products: ["transactions"],
    transactions: { days_requested: 90 },
    country_codes: ["US"],
    language: "en",
    ...(redirect ? { redirect_uri: redirect } : {}),
  });
}

export function exchangePublicToken(publicToken: string) {
  return call<{ access_token: string; item_id: string }>("/item/public_token/exchange", { public_token: publicToken });
}

export function getAccounts(accessToken: string) {
  return call<{ accounts: PlaidAccount[]; item: { institution_name?: string | null; institution_id?: string | null } }>("/accounts/get", {
    access_token: accessToken,
  });
}

// All changes since `cursor` (or everything, the first time).
export async function syncTransactions(accessToken: string, cursor: string | null) {
  const added: PlaidTransaction[] = [];
  const modified: PlaidTransaction[] = [];
  const removed: { transaction_id: string }[] = [];
  let next = cursor ?? undefined;
  for (let page = 0; page < 50; page++) {
    const r = await call<{ added: PlaidTransaction[]; modified: PlaidTransaction[]; removed: { transaction_id: string }[]; has_more: boolean; next_cursor: string }>("/transactions/sync", {
      access_token: accessToken,
      ...(next ? { cursor: next } : {}),
      count: 500,
    });
    added.push(...r.added);
    modified.push(...r.modified);
    removed.push(...r.removed);
    next = r.next_cursor;
    if (!r.has_more) break;
  }
  return { added, modified, removed, cursor: next ?? null };
}

export function removeItem(accessToken: string) {
  return call<object>("/item/remove", { access_token: accessToken });
}

// Sandbox only: a test bank login without opening Plaid's window.
export function sandboxPublicToken() {
  return call<{ public_token: string }>("/sandbox/public_token/create", {
    institution_id: "ins_109508", // "First Platypus Bank", Plaid's test bank
    initial_products: ["transactions"],
  });
}
