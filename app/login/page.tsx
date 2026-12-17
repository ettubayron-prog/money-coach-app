import { Suspense } from "react";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4">
      <div>
        <h1 className="text-2xl font-semibold">Money Coach</h1>
        <p className="text-sm text-muted-foreground">We&apos;ll email you a login code. No password needed.</p>
      </div>
      {/* The form reads ?error= from the address bar, which needs a Suspense boundary. */}
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
