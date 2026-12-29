import "server-only";
import type { Email } from "@/lib/email";

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.ALERT_EMAIL_FROM);
}

export async function sendEmail(to: string, email: Email): Promise<{ sent: boolean; reason?: string }> {
  if (!emailConfigured()) return { sent: false, reason: "RESEND_API_KEY is not set, so emails are off." };
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.ALERT_EMAIL_FROM, to: [to], subject: email.subject, html: email.html, text: email.text }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    return { sent: false, reason: `Resend said ${res.status}: ${body.slice(0, 200)}` };
  }
  return { sent: true };
}
