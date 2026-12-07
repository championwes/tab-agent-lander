/**
 * POST /api/webinar
 *
 * Webinar registration for small brokerages (/webinar).
 *   1. Appends a row to the recruitment team's Google Sheet (Apps Script web app).
 *   2. Emails the registrant their watch link.
 *   3. Emails the recruitment team a notification with every field.
 *
 * The form asks only for work email and insurance renewal timing (name, brokerage
 * and revenue get enriched later). The other fields are still accepted if sent.
 *
 * Env vars (Cloudflare Pages → Settings → Environment variables):
 *   WEBINAR_SHEET_URL     — Apps Script web-app URL (see scripts/webinar-google-sheet.gs)
 *   WEBINAR_SHEET_TOKEN   — shared secret; must match TOKEN in the Apps Script
 *   WEBINAR_NOTIFY_EMAIL  — optional; who gets the notification (comma-separated ok).
 *                           Falls back to NOTIFY_EMAIL, then the site default.
 *   RESEND_API_KEY, FROM_EMAIL, SITE_URL — shared with the other forms.
 */

import { DEFAULTS, escapeHtml, json, sendEmail } from "./_lib.js";
import { ATTR_KEYS, appendToSheet, extractAddress, isEmail, notifyList, row as rowFor, shell, str } from "./_webinar.js";

const row = (label, value) => rowFor(label, value, escapeHtml);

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
  if (!reg.renewal || !isEmail(reg.email)) {
    return json({ error: "missing required fields" }, 400);
  }
  const attribution = body.attribution && typeof body.attribution === "object" ? body.attribution : {};
  // Review preview (/webinar-preview): send the confirmation so reviewers see it, but keep test
  // signups out of the recruitment sheet and the team's inbox.
  const preview = body.preview === true;
  const submittedAt = new Date().toISOString();

  const siteUrl = (env.SITE_URL || new URL(request.url).origin || DEFAULTS.SITE_URL).replace(/\/$/, "");
  const watchPath = `/${preview ? "webinar-preview" : "webinar"}/watch/`;
  const watchUrl = `${siteUrl}${watchPath}`;
  const fromEmail = env.FROM_EMAIL || DEFAULTS.FROM_EMAIL;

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
  }, "registrations");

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
  const who = [reg.firstName, reg.lastName].filter(Boolean).join(" ");
  const label = reg.brokerage ? `${reg.brokerage}${who ? ` (${who})` : ""}` : (who || reg.email);
  const notify = preview ? Promise.resolve({ ok: true, skipped: "preview" }) : sendEmail(env, {
    to: notifyList(env, DEFAULTS.NOTIFY_EMAIL),
    subject: `${hot ? "[Renewal ≤90 days] " : ""}Webinar registration: ${label}`,
    replyTo: reg.email,
    html: notifyHtml(reg, attribution, submittedAt, sheetResult, hot),
  });

  await Promise.allSettled([confirm, notify]);
  console.log("WEBINAR_REG", JSON.stringify({ preview, email: reg.email, renewal: reg.renewal, sheet: sheetResult.ok }));

  return json({ ok: true, watchUrl: watchPath });
}

function confirmHtml(reg, watchUrl, siteUrl) {
  return shell(`
    <p>${reg.firstName ? `Hi ${escapeHtml(reg.firstName)},` : "Hi there,"}</p>
    <p>Thanks for registering. Here's your link to the full webinar, <strong>The Montgomery ruling, broker liability, and your three options at renewal</strong>, with Brian AuBuchon and Chad Allen of TAB:</p>
    <p style="margin:26px 0;">
      <a href="${escapeHtml(watchUrl)}" style="display:inline-block;background:#0d3b66;color:#ffffff;font-weight:600;text-decoration:none;padding:14px 22px;border-radius:6px;">Watch the webinar (43 min)</a>
    </p>
    <p>It covers what the Supreme Court's decision means for brokers, why liability premiums are climbing even for brokers with clean records, and an honest look at your options at renewal: close, consolidate, or join an agency.</p>
    <p>If your renewal is coming up and you'd like to see what your brokerage would look like as a TAB agency, keeping your customers and team under TAB's authority and insurance, just reply to this email, call us at 314-714-3408, or
      <a href="${escapeHtml(watchUrl)}#talk">ask our agency team to reach out</a>.
    </p>
    <p>Talk soon,<br/>The TAB team</p>
    <hr style="border:none;border-top:1px solid #e5e7eb;margin:28px 0;" />
    <p style="font-size:12px;color:#6b7280;">If the button doesn't work, paste this into your browser:<br/><span style="word-break:break-all;">${escapeHtml(watchUrl)}</span></p>
    <p style="font-size:12px;color:#6b7280;">TAB LLC · 4824 Park 370 Blvd, Hazelwood, MO 63042 · <a href="${escapeHtml(siteUrl)}" style="color:#6b7280;">${escapeHtml(siteUrl.replace(/^https?:\/\//, ""))}</a></p>
  `);
}

function notifyHtml(reg, attribution, submittedAt, sheetResult, hot) {
  const present = ATTR_KEYS.filter((k) => attribution[k]);
  const name = [reg.firstName, reg.lastName].filter(Boolean).map(escapeHtml).join(" ");
  return shell(`
    <h2 style="margin:0 0 6px;color:#0d3b66;">New webinar registration</h2>
    ${hot ? `<p style="margin:0 0 14px;padding:10px 12px;background:#fef3c7;border-radius:6px;color:#92400e;font-size:14px;"><strong>Renewal within 90 days.</strong> Follow up quickly.</p>` : ""}
    <table style="border-collapse:collapse;width:100%;font-size:14px;"><tbody>
      ${row("Email", `<a href="mailto:${escapeHtml(reg.email)}">${escapeHtml(reg.email)}</a>`)}
      ${row("Insurance renewal", `<strong>${escapeHtml(reg.renewal)}</strong>`)}
      ${name ? row("Name", name) : ""}
      ${reg.phone ? row("Phone", `<a href="tel:${escapeHtml(reg.phone)}">${escapeHtml(reg.phone)}</a>`) : ""}
      ${reg.brokerage ? row("Brokerage", escapeHtml(reg.brokerage)) : ""}
      ${reg.mc ? row("MC number", escapeHtml(reg.mc)) : ""}
      ${reg.revenue ? row("Annual revenue", escapeHtml(reg.revenue)) : ""}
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
