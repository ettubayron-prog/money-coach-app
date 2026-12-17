import "server-only";

// Emails go through Resend's API (https://resend.com/docs/api-reference/emails/send-email).
// With no RESEND_API_KEY nothing is sent: the caller still gets the email
// back, so Settings can show a preview.

export type Email = { subject: string; html: string; text: string };
export type Section = { heading: string; lines: string[] };

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// A plain black-and-white email that reads well on a phone.
export function renderEmail(title: string, intro: string | null, sections: Section[]): Email {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";
  const html = `<!doctype html><html><body style="margin:0;padding:24px 16px;background:#fff;color:#111;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5">
<div style="max-width:520px;margin:0 auto">
<h1 style="font-size:20px;margin:0 0 12px">${escape(title)}</h1>
${intro ? `<p style="margin:0 0 16px">${escape(intro)}</p>` : ""}
${sections
  .map(
    (s) => `<h2 style="font-size:15px;margin:20px 0 6px">${escape(s.heading)}</h2>
<ul style="margin:0;padding-left:18px">${s.lines.map((l) => `<li style="margin:0 0 4px">${escape(l)}</li>`).join("")}</ul>`
  )
  .join("\n")}
${appUrl ? `<p style="margin:24px 0 0"><a href="${escape(appUrl)}" style="color:#111">Open Money Coach</a></p>` : ""}
<p style="margin:16px 0 0;color:#737373;font-size:12px">Money Coach explains your own numbers. It doesn't give investment advice or recommend financial products.</p>
</div></body></html>`;
  const text = [title, intro, ...sections.map((s) => `${s.heading}\n${s.lines.map((l) => `- ${l}`).join("\n")}`), appUrl]
    .filter(Boolean)
    .join("\n\n");
  return { subject: title, html, text };
}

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
