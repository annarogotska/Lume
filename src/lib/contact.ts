/* Contact form submission.
   1. POST to our own API (server/contact-api, served at /api/contact). It re-checks
      honeypot + timestamp + Turnstile, stores the lead and emails it via Resend.
   2. If the API answers `emailed: false` (Resend not configured / failed) or is
      unreachable, the browser delivers the brief via Web3Forms — its free plan
      only accepts submissions from browsers, not from servers. */

export interface ContactPayload {
  name: string;
  email: string;
  type: string;
  budget?: string;
  message?: string;
  honeypot: string;
  loadedAt: number;
  turnstileToken: string;
}

// Public by design: Web3Forms access keys are meant to live in client code.
const WEB3FORMS_KEY = "ebf50d7f-3ccd-4013-86bb-1046a208dcf4";

class ValidationError extends Error {}

async function sendViaWeb3Forms(p: ContactPayload): Promise<void> {
  const res = await fetch("https://api.web3forms.com/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      access_key: WEB3FORMS_KEY,
      name: p.name,
      email: p.email,
      subject: `New project brief — ${p.name} (${p.type || "—"})`,
      message: [`Type: ${p.type || "—"}`, p.budget ? `Budget: ${p.budget}` : null, p.message ? `\n${p.message}` : null]
        .filter(Boolean)
        .join("\n"),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.success) throw new Error(data.message ?? "Web3Forms error");
}

export async function submitContact(payload: ContactPayload): Promise<void> {
  let emailed: boolean | undefined;
  try {
    const res = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 400) throw new ValidationError(data.error ?? "Please check the form.");
    if (!res.ok || data.error) throw new Error(data.error ?? `API ${res.status}`);
    emailed = data.emailed;
  } catch (err) {
    if (err instanceof ValidationError) throw err;
    console.warn("Contact API unavailable, sending via Web3Forms:", err);
    emailed = false;
  }
  if (emailed === false) await sendViaWeb3Forms(payload);
}
