/* Contact form submission to our own API (server/contact-api, served at /api/contact).
   Server-side re-checks honeypot + timestamp + Turnstile, so a request that skips
   the browser (posted straight to the API) can't skip those checks too. */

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

export async function submitContact(payload: ContactPayload): Promise<void> {
  const res = await fetch("/api/contact", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(data.error ?? "Contact submission failed");
}
