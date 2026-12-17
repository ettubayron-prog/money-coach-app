"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { sendLoginEmail, signInWithGoogle, verifyLoginCode, type LoginState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm() {
  const error = useSearchParams().get("error");
  const linkFailed = error === "link";
  const [sendState, sendAction, sending] = useActionState<LoginState, FormData>(sendLoginEmail, null);
  const [codeState, codeAction, verifying] = useActionState<LoginState, FormData>(verifyLoginCode, null);
  const state = codeState ?? sendState;

  if (!sendState?.sent) {
    return (
      <>
        <form action={signInWithGoogle}>
          <Button type="submit" className="h-11 w-full text-base">Continue with Google</Button>
        </form>
        {(error === "google" || error === "denied") && (
          <p className="text-sm text-destructive" role="status">
            {error === "denied" ? "That Google account isn't allowed. Use your own." : "Couldn't start Google login. Try again."}
          </p>
        )}
        <p className="text-center text-sm text-muted-foreground">or</p>
        <form action={sendAction} className="flex flex-col gap-3">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required className="h-11 text-base" />
          <Button type="submit" disabled={sending} className="h-11 text-base">
            {sending ? "Sending…" : "Email me a login code"}
          </Button>
        </form>
        {sendState && <p className="text-sm text-destructive" role="status">{sendState.message}</p>}
        {!sendState && linkFailed && (
          <p className="text-sm text-destructive" role="status">
            That login link was expired or already used. Request a new email and type the code instead.
          </p>
        )}
      </>
    );
  }

  return (
    <>
      <form action={codeAction} className="flex flex-col gap-3">
        <input type="hidden" name="email" value={sendState.email} />
        <Label htmlFor="code">Code from the email</Label>
        <Input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,10}"
          required
          autoFocus
          className="h-11 text-base tracking-widest"
        />
        <Button type="submit" disabled={verifying} className="h-11 text-base">
          {verifying ? "Checking…" : "Log in"}
        </Button>
      </form>
      <p className={codeState ? "text-sm text-destructive" : "text-sm"} role="status">{state?.message}</p>
    </>
  );
}
