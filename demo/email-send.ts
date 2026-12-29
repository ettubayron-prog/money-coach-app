// Stands in for lib/email-send.ts: the demo sends no email.
import type { Email } from "@/lib/email";

export const emailConfigured = () => false;
export async function sendEmail(to: string, email: Email): Promise<{ sent: boolean; reason?: string }> {
  void to;
  void email;
  return { sent: false, reason: "Email is off in the demo." };
}
