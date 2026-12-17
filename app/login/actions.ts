"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { message: string; sent: boolean; email?: string } | null;

function normalize(email: FormDataEntryValue | null) {
  return String(email ?? "").trim().toLowerCase();
}

// One tap: send you to Google; it returns to /auth/callback with a code.
export async function signInWithGoogle() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback` },
  });
  redirect(error || !data.url ? "/login?error=google" : data.url);
}

// Step 1: email a login link + code. Sending a new one cancels the previous one.
export async function sendLoginEmail(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = normalize(formData.get("email"));
  const allowed = normalize(process.env.ALLOWED_EMAIL ?? "");

  if (!email || email !== allowed) {
    return { message: `"${email}" isn't allowed to use Money Coach. Check for a typo or autofill.`, sent: false };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      // Public sign-ups are off: the user must already exist in Supabase.
      shouldCreateUser: false,
      emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback`,
    },
  });

  if (error) {
    return { message: `Couldn't send the email: ${error.message}`, sent: false };
  }
  return { message: "Check your email. Type the code below, or tap the link in the email.", sent: true, email };
}

// Step 2: log in with the code from the newest email.
export async function verifyLoginCode(prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = normalize(formData.get("email"));
  const token = String(formData.get("code") ?? "").replace(/\D/g, "");

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });

  if (error) {
    return { message: "That code didn't work. Use the code from the newest email.", sent: true, email };
  }
  redirect("/");
}
