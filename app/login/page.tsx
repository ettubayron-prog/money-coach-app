import { Suspense } from "react";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4">
      <div>
        <p className="text-sm font-medium text-muted-foreground">Money Coach</p>
        <h1 className="mt-1 text-4xl leading-tight font-semibold tracking-tight">Know what you can spend today.</h1>
        <p className="mt-3 text-sm text-muted-foreground">We&apos;ll email you a login code. No password needed.</p>
      </div>
      {/* The form reads ?error= from the address bar, which needs a Suspense boundary. */}
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
