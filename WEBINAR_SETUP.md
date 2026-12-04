# Broker webinar: setup

Pages: `growwithtab.com/webinar/` (registration) → `growwithtab.com/webinar/watch/` (video).
Each registration adds a row to the recruitment team's Google Sheet, emails the registrant
their watch link, and emails the team a notification (flagged when renewal is within 90 days).

Two things go live only after you do them: the Google Sheet connection and the video.

## 1. Connect the Google Sheet (about 10 minutes, once)

1. Create a Google Sheet for the recruitment team, e.g. "TAB Webinar Registrations", and share it with them.
2. In the Sheet: **Extensions → Apps Script**. Delete what's there and paste in
   `scripts/webinar-google-sheet.gs` from this repo.
3. Make up a long random secret (run `openssl rand -hex 24` in Terminal) and paste it as `TOKEN` on line 14. Save.
4. **Deploy → New deployment → Select type: Web app.**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Deploy, approve the Google permissions prompt, and copy the **Web app URL**.
5. Open the Web app URL in a browser. You should see `{"ok":true,"message":"TAB webinar sheet endpoint is running"}`.
6. Cloudflare Pages → **tab-agent-lander → Settings → Variables and Secrets** (Production), add:
   - `WEBINAR_SHEET_URL` = the Web app URL
   - `WEBINAR_SHEET_TOKEN` = the same secret as step 3 (mark it **Encrypted**)
   - `WEBINAR_NOTIFY_EMAIL` = recruitment team emails, comma-separated (optional; defaults to NOTIFY_EMAIL)
7. Redeploy (Deployments → latest → Retry deployment) so the variables take effect.
8. Register yourself on `/webinar/`. A row appears on a "Webinar Registrations" tab with headers;
   the last two columns ("Follow-up status", "Notes") are for the team.

If the Sheet is ever down or misconfigured, nothing is lost: the team notification email has every
field and says "Google Sheet: NOT added".

## 2. Add the video

The 43-minute video is too large to host on Cloudflare Pages (25 MB file limit). Upload it to
**YouTube as Unlisted** (or Vimeo), then put the link in `data-video-url` in
`site/webinar/watch/index.html`:

```html
<div class="wb-player" id="wb-player" data-video-url="https://youtu.be/XXXXXXXXXXX">
```

YouTube, Vimeo and direct .mp4 links all work, and the chapter list becomes clickable.
Until then the page shows "The video is being uploaded."

## 3. Tracking

- GTM, LinkedIn Insight Tag, Apollo and the Champion portal tracker are on both pages.
- Successful registration pushes `dataLayer` event **`webinar_registration`**. Build GA4 and LinkedIn
  conversions on a GTM Custom Event trigger with that name.
- Clicks on "Book a 30-minute call" on the watch page push **`webinar_book_call_click`**.
- UTM parameters on the landing URL are saved to the Sheet and the notification email.
