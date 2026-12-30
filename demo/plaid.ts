// Stands in for lib/plaid.ts: bank sync is off in the demo.
export type { PlaidAccount, PlaidTransaction } from "../lib/plaid";

export class PlaidError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}
const off = async (): Promise<never> => {
  throw new PlaidError("DEMO", "Bank sync is off in the demo.");
};
export const plaidConfigured = () => false;
export const plaidEnv = (): "sandbox" | "production" => "sandbox";
export const oauthRedirectUri = () => null;
export const createLinkToken: (userId: string) => Promise<never> = off;
export const exchangePublicToken: (token: string) => Promise<never> = off;
export const getAccounts: (token: string) => Promise<never> = off;
export const syncTransactions: (token: string, cursor: string | null) => Promise<never> = off;
export const removeItem: (token: string) => Promise<never> = off;
export const sandboxPublicToken: () => Promise<never> = off;
