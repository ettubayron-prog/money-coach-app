import "server-only";

// Emails go through Resend's API (https://resend.com/docs/api-reference/emails/send-email).
// This file only builds the email. Sending lives in email-send.ts.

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
