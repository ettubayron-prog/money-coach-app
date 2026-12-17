"use client";

import { useEffect, useState, useTransition } from "react";
import { usePlaidLink } from "react-plaid-link";
import { connectTestBank, finishConnect, linkToken, syncIfStale, syncNow } from "./actions";
import { Button } from "@/components/ui/button";
import { FormMessage, type ActionState } from "@/components/form";

// "Connect a bank": gets a link token, then opens Plaid's own window
// (your bank password goes to the bank through Plaid, never to Money Coach).
// Chase (OAuth) sends you to its own site and back to /bank?oauth_state_id=…
// Plaid's window must then reopen with the SAME link token, so it's kept in
// this browser for those few minutes.
const TOKEN_KEY = "plaid_link_token";
function rememberToken(t: string) {
  try {
    localStorage.setItem(TOKEN_KEY, t);
  } catch {}
}
function returningFromBank(): { token: string; uri: string } | null {
  if (typeof window === "undefined" || !window.location.search.includes("oauth_state_id=")) return null;
  try {
    const t = localStorage.getItem(TOKEN_KEY);
    return t ? { token: t, uri: window.location.href } : null;
  } catch {
    return null;
  }
}

export function ConnectBank({ sandbox }: { sandbox: boolean }) {
  const [returning] = useState(returningFromBank);
  const [token, setToken] = useState<string | null>(returning?.token ?? null);
  const [message, setMessage] = useState<ActionState>(null);
  const [busy, startTransition] = useTransition();

  const { open, ready } = usePlaidLink({
    token,
    ...(returning ? { receivedRedirectUri: returning.uri } : {}),
    onSuccess: (publicToken) => {
      // Done: forget the token and clean ?oauth_state_id=… off the address.
      try {
        localStorage.removeItem(TOKEN_KEY);
      } catch {}
      if (returning) window.history.replaceState(null, "", "/bank");
      if (!publicToken) return setMessage({ ok: false, message: "The bank window didn't return a connection. Try again." });
      startTransition(async () => setMessage(await finishConnect(publicToken)));
    },
    onExit: (err) => err && setMessage({ ok: false, message: err.display_message ?? "The bank window closed before finishing." }),
  });
  // Open the window as soon as the token arrives.
  useEffect(() => {
    if (token && ready) open();
  }, [token, ready, open]);

  return (
    <div className="flex flex-col gap-2">
      <Button
        disabled={busy}
        className="h-11 text-base"
        onClick={() =>
          startTransition(async () => {
            const r = await linkToken();
            if ("token" in r) {
              rememberToken(r.token);
              setToken(r.token);
            }
            else setMessage(r);
          })
        }
      >
        {busy ? "Working…" : "Connect a bank"}
      </Button>
      {sandbox && (
        <Button variant="outline" disabled={busy} className="h-11 text-base" onClick={() => startTransition(async () => setMessage(await connectTestBank()))}>
          Connect Plaid&apos;s test bank (sandbox)
        </Button>
      )}
      <FormMessage state={message} />
    </div>
  );
}

export function SyncButton() {
  const [message, setMessage] = useState<ActionState>(null);
  const [busy, startTransition] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      <Button variant="outline" disabled={busy} className="h-11 text-base" onClick={() => startTransition(async () => setMessage(await syncNow()))}>
        {busy ? "Syncing…" : "Sync now"}
      </Button>
      <FormMessage state={message} />
    </div>
  );
}

// Put on Home: syncs in the background if it's been a while.
export function AutoSync() {
  useEffect(() => {
    void syncIfStale();
  }, []);
  return null;
}
