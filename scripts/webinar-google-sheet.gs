/**
 * TAB webinar registrations -> Google Sheet
 *
 * Paste this into the recruitment team's Google Sheet:
 *   Extensions -> Apps Script -> replace everything -> set TOKEN -> Save
 *   Deploy -> New deployment -> Web app
 *     Execute as: Me    Who has access: Anyone
 *   Copy the Web app URL into Cloudflare Pages as WEBINAR_SHEET_URL,
 *   and the same TOKEN as WEBINAR_SHEET_TOKEN.
 *
 * The site's /api/webinar function posts { token, row } here for every registration.
 */

const TOKEN = 'PASTE-THE-SAME-SECRET-YOU-SET-AS-WEBINAR_SHEET_TOKEN';
const SHEET_NAME = 'Webinar Registrations';

// Column headers and the field each one reads from the site's row.
const COLUMNS = [
  ['Registered (UTC)',   'submittedAt'],
  ['First name',         'firstName'],
  ['Last name',          'lastName'],
  ['Email',              'email'],
  ['Phone',              'phone'],
  ['Brokerage',          'brokerage'],
  ['MC number',          'mc'],
  ['Insurance renewal',  'renewal'],
  ['Annual revenue',     'revenue'],
  ['utm_source',         'utm_source'],
  ['utm_medium',         'utm_medium'],
  ['utm_campaign',       'utm_campaign'],
  ['utm_content',        'utm_content'],
  ['utm_term',           'utm_term'],
  ['li_fat_id',          'li_fat_id'],
  ['gclid',              'gclid'],
  ['Landing URL',        'pageUrl'],
  ['Follow-up status',   null],   // for the recruitment team
  ['Notes',              null],   // for the recruitment team
];

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (!TOKEN || TOKEN.indexOf('PASTE-') === 0 || body.token !== TOKEN) {
      return respond({ ok: false, error: 'unauthorized' });
    }
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sheet = getSheet();
      const r = body.row || {};
      sheet.appendRow(COLUMNS.map(([, key]) => (key ? clean(r[key]) : '')));
    } finally {
      lock.releaseLock();
    }
    return respond({ ok: true });
  } catch (err) {
    return respond({ ok: false, error: String(err) });
  }
}

// Visiting the URL in a browser confirms the deployment is live.
function doGet() {
  return respond({ ok: true, message: 'TAB webinar sheet endpoint is running' });
}

function getSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(COLUMNS.map(([header]) => header));
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, COLUMNS.length).setFontWeight('bold').setBackground('#e8eef5');
  }
  return sheet;
}

// Text that starts with = + - @ would run as a formula; store it as plain text instead.
function clean(v) {
  const s = String(v == null ? '' : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function respond(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
