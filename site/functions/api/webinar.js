/**
 * POST /api/webinar
 *
 * Webinar registration for small brokerages (/webinar).
 *   1. Appends a row to the recruitment team's Google Sheet (Apps Script web app).
 *   2. Emails the registrant their watch link.
 *   3. Emails the recruitment team a notification with every field.
 *
 * Env vars (Cloudflare Pages → Settings → Environment variables):
 *   WEBINAR_SHEET_URL     — Apps Script web-app URL (see scripts/webinar-google-sheet.gs)
 *   WEBINAR_SHEET_TOKEN   — shared secret; must match TOKEN in the Apps Script
 *   WEBINAR_NOTIFY_EMAIL  — optional; who gets the notification (comma-separated ok).
 *                           Falls back to NOTIFY_EMAIL, then the site default.
 *   RESEND_API_KEY, FROM_EMAIL, SITE_URL — shared with the other forms.
 */

import { DEFAULTS, escapeHtml, json, sendEmail } from "./_lib.js";

const BOOK_URL = "https://meetings-na2.hubspot.com/brian-aubuchon?uuid=6d1750eb-50ef-4dce-ad5d-9bf71dc2f1e6";
const ATTR_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "li_fat_id", "gclid"];

export async function onRequestPost(context) {
  const { request, env } = context;

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid json" }, 400);
  }

  // Bots fill the hidden "website" field; accept silently and do nothing.
  if (str(body.website)) return json({ ok: true });

  const reg = {
    firstName: str(body.firstName),
    lastName: str(body.lastName),
    email: str(body.email).toLowerCase(),
    phone: str(body.phone),
    brokerage: str(body.brokerage),
    mc: str(body.mc),
    renewal: str(body.renewal),
    revenue: str(body.revenue),
    pageUrl: str(body.pageUrl),
  };
  if (!reg.firstName || !reg.lastName || !reg.brokerage || !reg.renewal || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(reg.email)) {
    return json({ error: "missing required fields" }, 400);
  }
  const attribution = body.attribution && typeof body.attribution === "object" ? body.attribution : {};
  // Review preview (/webinar-preview): send the confirmation so reviewers see it, but keep test
  // signups out of the recruitment sheet and the team's inbox.
  const preview = body.preview === true;
  const submittedAt = new Date().toISOString();

  const siteUrl = (env.SITE_URL || new URL(request.url).origin || DEFAULTS.SITE_URL).replace(/\/$/, "");
  const watchUrl = `${siteUrl}/${preview ? "webinar-preview" : "webinar"}/watch/`;
  const fromEmail = env.FROM_EMAIL || DEFAULTS.FROM_EMAIL;
  const notifyTo = (env.WEBINAR_NOTIFY_EMAIL || env.NOTIFY_EMAIL || DEFAULTS.NOTIFY_EMAIL)
    .split(",").map((s) => s.trim()).filter(Boolean);

  // 1. Google Sheet row (column order matches the header row in the Apps Script)
  const sheet = preview ? Promise.resolve({ ok: false, reason: "preview" }) : appendToSheet(env, {
    submittedAt,
    firstName: reg.firstName,
    lastName: reg.lastName,
    email: reg.email,
    phone: reg.phone,
    brokerage: reg.brokerage,
    mc: reg.mc,
    renewal: reg.renewal,
    revenue: reg.revenue,
    ...Object.fromEntries(ATTR_KEYS.map((k) => [k, str(attribution[k])])),
    pageUrl: reg.pageUrl,
  });

  // 2. Registrant: their watch link
  const confirm = sendEmail(env, {
    to: reg.email,
    subject: `${preview ? "[Preview] " : ""}Your webinar: broker liability and your options at renewal`,
    replyTo: extractAddress(fromEmail),
    html: confirmHtml(reg, watchUrl, siteUrl),
  });

  const sheetResult = await sheet;

  // 3. Recruitment team notification (sent after the sheet write so it can report it)
  const hot = /90 days/i.test(reg.renewal);
  const notify = preview ? Promise.resolve({ ok: true, skipped: "preview" }) : sendEmail(env, {
    to: notifyTo,
    subject: `${hot ? "[Renewal ≤90 days] " : ""}Webinar registration: ${reg.brokerage} (${reg.firstName} ${reg.lastName})`,
    replyTo: reg.email,
    html: notifyHtml(reg, attribution, submittedAt, sheetResult, hot),
  });

  await Promise.allSettled([confirm, notify]);
  console.log("WEBINAR_REG", JSON.stringify({ preview, email: reg.email, brokerage: reg.brokerage, renewal: reg.renewal, sheet: sheetResult.ok }));

  return json({ ok: true, watchUrl: preview ? "/webinar-preview/watch/" : "/webinar/watch/" });
}

async function appendToSheet(env, row) {
  if (!env.WEBINAR_SHEET_URL) return { ok: false, reason: "WEBINAR_SHEET_URL not set" };
  try {
    const res = await fetch(env.WEBINAR_SHEET_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: env.WEBINAR_SHEET_TOKEN || "", row }),
    });
    const text = await res.text().catch(() => "");
    let parsed = {};
    try { parsed = JSON.parse(text); } catch { /* Apps Script error pages are HTML */ }
    if (!res.ok || parsed.ok !== true) {
      console.error("sheet append failed", res.status, text.slice(0, 300));
      return { ok: false, reason: parsed.error || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    console.error("sheet append error", err);
    return { ok: false, reason: String(err) };
  }
}

function str(v) {
  return String(v ?? "").trim().slice(0, 300);
}

function extractAddress(from) {
  const m = from.match(/<([^>]+)>/);
  return m ? m[1] : from;
}

function confirmHtml(reg, watchUrl, siteUrl) {
  return shell(`
    <p>Hi ${escapeHtml(reg.firstName)},</p>
    <p>Thanks for registering. Here's your link to the full webinar, <strong>The Montgomery ruling, broker liability, and your three options at renewal</strong>, with Brian AuBuchon and Chad Allen of TAB:</p>
    <p style="margin:26px 0;">
      <a href="${escapeHtml(watchUrl)}" style="display:inline-block;background:#0d3b66;color:#ffffff;font-weight:600;text-decoration:none;padding:14px 22px;border-radius:6px;">Watch the webinar (43 min)</a>
    </p>
    <p>It covers what the Supreme Court's decision means for brokers, why liability premiums are climbing even for brokers with clean records, and an honest look at your three options at renewal: close, consolidate, or join an agency.</p>
    <p>If your renewal is coming up and you'd like to see what ${escapeHtml(reg.brokerage)} would look like as a TAB agency, keeping your customers and team under TAB's authority and insurance, you can grab time with our agency team here:<br/>
      <a href="${BOOK_URL}">Book a 30-minute call</a>
    </p>
    <p>Talk soon,<br/>The TAB team</p>
    <hr style="border:none;border-top:1px solid #e5e7eb;margin:28px 0;" />
    <p style="font-size:12px;color:#6b7280;">If the button doesn't work, paste this into your browser:<br/><span style="word-break:break-all;">${escapeHtml(watchUrl)}</span></p>
    <p style="font-size:12px;color:#6b7280;">TAB LLC · 4824 Park 370 Blvd, Hazelwood, MO 63042 · <a href="${escapeHtml(siteUrl)}" style="color:#6b7280;">${escapeHtml(siteUrl.replace(/^https?:\/\//, ""))}</a></p>
  `);
}

function notifyHtml(reg, attribution, submittedAt, sheetResult, hot) {
  const present = ATTR_KEYS.filter((k) => attribution[k]);
  return shell(`
    <h2 style="margin:0 0 6px;color:#0d3b66;">New webinar registration</h2>
    ${hot ? `<p style="margin:0 0 14px;padding:10px 12px;background:#fef3c7;border-radius:6px;color:#92400e;font-size:14px;"><strong>Renewal within 90 days.</strong> Follow up quickly.</p>` : ""}
    <table style="border-collapse:collapse;width:100%;font-size:14px;"><tbody>
      ${row("Name", `${escapeHtml(reg.firstName)} ${escapeHtml(reg.lastName)}`)}
      ${row("Email", `<a href="mailto:${escapeHtml(reg.email)}">${escapeHtml(reg.email)}</a>`)}
      ${row("Phone", reg.phone ? `<a href="tel:${escapeHtml(reg.phone)}">${escapeHtml(reg.phone)}</a>` : "—")}
      ${row("Brokerage", escapeHtml(reg.brokerage))}
      ${row("MC number", escapeHtml(reg.mc) || "—")}
      ${row("Insurance renewal", `<strong>${escapeHtml(reg.renewal)}</strong>`)}
      ${row("Annual revenue", escapeHtml(reg.revenue) || "—")}
      ${row("Registered", escapeHtml(submittedAt))}
    </tbody></table>
    ${present.length || reg.pageUrl ? `
    <h3 style="margin:22px 0 8px;color:#0d3b66;font-size:15px;">Source</h3>
    <table style="border-collapse:collapse;width:100%;font-size:14px;"><tbody>
      ${present.map((k) => row(k, escapeHtml(attribution[k]))).join("")}
      ${reg.pageUrl ? row("Landing URL", escapeHtml(reg.pageUrl)) : ""}
    </tbody></table>` : ""}
    <p style="margin-top:18px;font-size:12px;color:${sheetResult.ok ? "#6b7280" : "#b91c1c"};">
      Google Sheet: ${sheetResult.ok ? "row added" : `NOT added (${escapeHtml(sheetResult.reason || "unknown")}) — this email has everything`}
    </p>
  `);
}

function row(label, value) {
  return `<tr>
    <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#6b7280;width:170px;">${escapeHtml(label)}</td>
    <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#111827;">${value}</td>
  </tr>`;
}

function shell(inner) {
  return `<!doctype html>
<html><body style="margin:0;background:#f5f6f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;background:#ffffff;">${inner}</div>
</body></html>`;
}
