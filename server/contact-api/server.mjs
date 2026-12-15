// Contact-form API for nuvel.studio (replaces the Supabase `contact` Edge Function).
// Zero dependencies: Node's built-in http + node:sqlite.
//
// Routes (Traefik sends https://nuvel.studio/api/* here):
//   POST /api/contact  — validate, store the lead in SQLite, email the studio
//   GET  /api/health   — liveness check
//
// Env (see .env.example next to this file):
//   RESEND_API_KEY, CONTACT_TO_EMAIL, CONTACT_FROM_EMAIL  — email via Resend
//   WEB3FORMS_KEY                                         — fallback while Resend isn't configured
//   TURNSTILE_SECRET_KEY                                  — Cloudflare Turnstile check (skipped if unset)
//   DB_PATH (default /data/leads.db), PORT (default 3000)
import http from "node:http";
import { DatabaseSync } from "node:sqlite";

const PORT = Number(process.env.PORT ?? 3000);
const DB_PATH = process.env.DB_PATH ?? "/data/leads.db";
const env = (k) => (process.env[k] ?? "").trim() || undefined;

const ALLOWED_ORIGINS = ["https://nuvel.studio", "https://www.nuvel.studio", "http://localhost:5173"];
const MAX_BODY = 32 * 1024;
const RATE_LIMIT = 5;                 // submissions per IP …
const RATE_WINDOW_MS = 15 * 60_000;   // … per 15 minutes
const URL_RE = /https?:\/\//i;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS contacts (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    name         TEXT NOT NULL,
    email        TEXT NOT NULL,
    project_type TEXT,
    budget       TEXT,
    message      TEXT,
    ip           TEXT,
    user_agent   TEXT,
    delivery     TEXT
  );
  CREATE INDEX IF NOT EXISTS contacts_ip_created ON contacts (ip, created_at);
`);
const countRecent = db.prepare("SELECT COUNT(*) AS n FROM contacts WHERE ip = ? AND created_at >= ?");
const insertLead = db.prepare(
  "INSERT INTO contacts (name, email, project_type, budget, message, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)",
);
const setDelivery = db.prepare("UPDATE contacts SET delivery = ? WHERE id = ?");

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error("too large"), { status: 413 })); req.destroy(); }
      else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

// Traefik overwrites X-Real-Ip with the address it received the connection from,
// so the client can't spoof it (X-Forwarded-For can be pre-filled by the client).
const clientIp = (req) => req.headers["x-real-ip"] || req.socket.remoteAddress || null;

async function turnstileOk(token, ip) {
  const secret = env("TURNSTILE_SECRET_KEY");
  if (!secret) return true; // not configured yet → don't block real people
  if (!token) return false;
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }),
  });
  const { success } = await r.json();
  return success === true;
}

async function notify({ name, email, type, budget, message }) {
  const subject = `New project brief — ${name} (${type || "—"})`;
  const RESEND = env("RESEND_API_KEY");
  const TO = env("CONTACT_TO_EMAIL");
  if (RESEND && TO) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env("CONTACT_FROM_EMAIL") ?? "Nuvel <onboarding@resend.dev>",
        to: [TO],
        reply_to: email,
        subject,
        html:
          `<h2 style="font-family:sans-serif">New brief from ${esc(name)}</h2>` +
          `<p style="font-family:sans-serif"><b>Email:</b> ${esc(email)}<br>` +
          `<b>Type:</b> ${esc(type) || "—"}<br>` +
          `<b>Budget:</b> ${esc(budget) || "—"}</p>` +
          `<p style="font-family:sans-serif"><b>Message:</b><br>${esc(message).replace(/\n/g, "<br>") || "—"}</p>`,
      }),
    });
    if (r.ok) return "resend";
    console.error("Resend error:", r.status, await r.text());
    // fall through to Web3Forms so the lead still reaches an inbox
  }
  const key = env("WEB3FORMS_KEY");
  if (!key) throw new Error("No email provider configured");
  const r = await fetch("https://api.web3forms.com/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      access_key: key,
      name,
      email,
      subject,
      message: [`Type: ${type || "—"}`, budget ? `Budget: ${budget}` : null, message ? `\n${message}` : null]
        .filter(Boolean)
        .join("\n"),
    }),
  });
  const data = await r.json().catch(() => ({}));
  if (!data.success) throw new Error(`Web3Forms error: ${data.message ?? r.status}`);
  return "web3forms";
}

async function handleContact(req, res) {
  const origin = req.headers.origin ?? req.headers.referer ?? "";
  if (!ALLOWED_ORIGINS.some((o) => origin.startsWith(o))) return send(res, 403, { error: "Forbidden" });

  let body;
  try { body = JSON.parse(await readBody(req)); } catch (e) {
    return send(res, e.status ?? 400, { error: "Bad request" });
  }

  // Silent bot filters: pretend success so bots learn nothing.
  if (body.honeypot) return send(res, 200, { ok: true });
  if (typeof body.loadedAt !== "number" || Date.now() - body.loadedAt < 3000) return send(res, 200, { ok: true });

  const ip = clientIp(req);
  if (!(await turnstileOk(body.turnstileToken, ip))) return send(res, 200, { ok: true });

  const lead = {
    name: str(body.name, 200),
    email: str(body.email, 200),
    type: str(body.type, 100),
    budget: str(body.budget, 100),
    message: str(body.message, 5000),
  };
  if (!lead.name || !lead.email) return send(res, 400, { error: "Name and email are required." });
  if (!EMAIL_RE.test(lead.email)) return send(res, 400, { error: "Please enter a valid email." });
  if (URL_RE.test(lead.name)) return send(res, 200, { ok: true }); // link in the name field — spam pattern
  if (lead.message && lead.message.length < 10) {
    return send(res, 400, { error: "Please tell us a bit more about your project." });
  }

  if (ip) {
    const since = new Date(Date.now() - RATE_WINDOW_MS).toISOString();
    if (countRecent.get(ip, since).n >= RATE_LIMIT) return send(res, 200, { ok: true });
  }

  const { lastInsertRowid: id } = insertLead.run(
    lead.name, lead.email, lead.type || null, lead.budget || null, lead.message || null,
    ip, String(req.headers["user-agent"] ?? "").slice(0, 500) || null,
  );

  try {
    setDelivery.run(await notify(lead), id);
  } catch (e) {
    // The lead is saved; report failure so the visitor can use email instead.
    console.error(`Lead #${id} saved but not emailed:`, e.message);
    setDelivery.run("failed", id);
    return send(res, 502, { error: "Could not send right now — please email us directly." });
  }
  return send(res, 200, { ok: true });
}

http
  .createServer(async (req, res) => {
    const path = (req.url ?? "/").split("?")[0];
    try {
      if (path === "/api/health") return send(res, 200, { ok: true });
      if (path === "/api/contact") {
        if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
        return await handleContact(req, res);
      }
      return send(res, 404, { error: "Not found" });
    } catch (e) {
      console.error(e);
      if (!res.headersSent) send(res, 500, { error: "Server error — please try again." });
    }
  })
  .listen(PORT, () => console.log(`contact-api listening on :${PORT}, db ${DB_PATH}`));
