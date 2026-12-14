/**
 * POST /api/webinar-contact
 *
 * "Talk to us" requests from the webinar pages (replaces the calendar link).
 *   1. Appends a row to the "Call Requests" tab of the recruitment Google Sheet.
 *   2. Emails the recruitment team (WEBINAR_NOTIFY_EMAIL → NOTIFY_EMAIL → default).
 *   3. Sends the requester a short confirmation.
 * Preview submissions (data-preview on the form) only send the confirmation.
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

  if (str(body.website)) return json({ ok: true });   // honeypot

  const req = {
    name: str(body.name),
    email: str(body.email).toLowerCase(),
    phone: str(body.phone),
    brokerage: str(body.brokerage),
    message: str(body.message, 2000),
    pageUrl: str(body.pageUrl),
  };
  if (!req.name || !isEmail(req.email)) return json({ error: "missing required fields" }, 400);

  const attribution = body.attribution && typeof body.attribution === "object" ? body.attribution : {};
  const preview = body.preview === true;
  const submittedAt = new Date().toISOString();
  const fromEmail = env.FROM_EMAIL || DEFAULTS.FROM_EMAIL;
  const firstName = req.name.split(/\s+/)[0];

  const sheet = preview ? Promise.resolve({ ok: false, reason: "preview" }) : appendToSheet(env, {
    submittedAt,
    ...req,
    ...Object.fromEntries(ATTR_KEYS.map((k) => [k, str(attribution[k])])),
  }, "contact");

  const confirm = sendEmail(env, {
    to: req.email,
    subject: `${preview ? "[Preview] " : ""}We got your request`,
    replyTo: extractAddress(fromEmail),
    html: shell(`
      <p>Hi ${escapeHtml(firstName)},</p>
      <p>Thanks for reaching out. Someone from TAB's agency team will contact you shortly to talk through what your brokerage would look like as a TAB agency.</p>
      <p>If your renewal is close and you'd rather talk now, call us at <a href="tel:3147143408">314-714-3408</a> or just reply to this email.</p>
      <p>Talk soon,<br/>The TAB team</p>
    `),
  });

  const sheetResult = await sheet;

  const notify = preview ? Promise.resolve({ ok: true, skipped: "preview" }) : sendEmail(env, {
    to: notifyList(env, DEFAULTS.NOTIFY_EMAIL),
    subject: `Call request from the webinar page: ${req.brokerage || req.name}`,
    replyTo: req.email,
    html: shell(`
      <h2 style="margin:0 0 6px;color:#0d3b66;">New call request</h2>
      <p style="margin:0 0 14px;color:#6b7280;font-size:14px;">Submitted from the broker webinar page. Reach out soon.</p>
      <table style="border-collapse:collapse;width:100%;font-size:14px;"><tbody>
        ${row("Name", escapeHtml(req.name))}
        ${row("Email", `<a href="mailto:${escapeHtml(req.email)}">${escapeHtml(req.email)}</a>`)}
        ${row("Phone", req.phone ? `<a href="tel:${escapeHtml(req.phone)}">${escapeHtml(req.phone)}</a>` : "—")}
        ${row("Brokerage", escapeHtml(req.brokerage) || "—")}
        ${row("Message", req.message ? escapeHtml(req.message).replace(/\n/g, "<br/>") : "—")}
        ${row("Submitted", escapeHtml(submittedAt))}
        ${req.pageUrl ? row("Page", escapeHtml(req.pageUrl)) : ""}
        ${ATTR_KEYS.filter((k) => attribution[k]).map((k) => row(k, escapeHtml(attribution[k]))).join("")}
      </tbody></table>
      <p style="margin-top:18px;font-size:12px;color:${sheetResult.ok ? "#6b7280" : "#b91c1c"};">
        Google Sheet: ${sheetResult.ok ? "row added to Call Requests" : `NOT added (${escapeHtml(sheetResult.reason || "unknown")}) — this email has everything`}
      </p>
    `),
  });

  await Promise.allSettled([confirm, notify]);
  console.log("WEBINAR_CONTACT", JSON.stringify({ preview, email: req.email, sheet: sheetResult.ok }));
  return json({ ok: true });
}
