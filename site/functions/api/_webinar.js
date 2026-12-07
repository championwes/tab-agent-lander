/**
 * Shared helpers for the webinar Functions (/api/webinar, /api/webinar-contact).
 */

export const ATTR_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "li_fat_id", "gclid"];

/**
 * Append a row to the recruitment team's Google Sheet via the Apps Script web app
 * (scripts/webinar-google-sheet.gs). `tab` picks the sheet tab: "registrations" or "contact".
 */
export async function appendToSheet(env, row, tab = "registrations") {
  if (!env.WEBINAR_SHEET_URL) return { ok: false, reason: "WEBINAR_SHEET_URL not set" };
  try {
    const res = await fetch(env.WEBINAR_SHEET_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: env.WEBINAR_SHEET_TOKEN || "", tab, row }),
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

export function str(v, max = 300) {
  return String(v ?? "").trim().slice(0, max);
}

export function isEmail(s) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);
}

export function extractAddress(from) {
  const m = from.match(/<([^>]+)>/);
  return m ? m[1] : from;
}

export function notifyList(env, fallback) {
  return (env.WEBINAR_NOTIFY_EMAIL || env.NOTIFY_EMAIL || fallback)
    .split(",").map((s) => s.trim()).filter(Boolean);
}

/** Label is escaped here; value must already be safe HTML. */
export function row(label, value, escape) {
  return `<tr>
    <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#6b7280;width:170px;">${escape(label)}</td>
    <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#111827;">${value}</td>
  </tr>`;
}

export function shell(inner) {
  return `<!doctype html>
<html><body style="margin:0;background:#f5f6f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;background:#ffffff;">${inner}</div>
</body></html>`;
}
