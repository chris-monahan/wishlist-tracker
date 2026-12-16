// The app sends exactly one kind of email: a link for resetting a password.
// With no SMTP settings it sends nothing and prints the message instead, which
// is all a developer's own machine needs.

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

export function mailIsConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST?.trim());
}

export async function sendMail(mail: Mail): Promise<void> {
  if (!mailIsConfigured()) {
    console.log(`\n--- Email not sent (no SMTP settings) ---\nTo: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n---\n`);
    return;
  }
  const { createTransport } = await import("nodemailer");
  const port = Number(process.env.SMTP_PORT) || 587;
  const user = process.env.SMTP_USER?.trim();
  const transport = createTransport({
    host: process.env.SMTP_HOST!.trim(),
    port,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465,
    auth: user ? { user, pass: process.env.SMTP_PASSWORD ?? "" } : undefined,
  });
  await transport.sendMail({ from: process.env.MAIL_FROM?.trim() || user, to: mail.to, subject: mail.subject, text: mail.text });
}
