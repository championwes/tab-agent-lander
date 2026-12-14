# Broker webinar: setup

Pages: `growwithtab.com/insurance-webinar/` (registration) → `growwithtab.com/insurance-webinar/watch/` (video).
They run in review mode (banner, `noindex`, `data-preview` forms) until the client approves.
Old links to `/webinar/` and `/webinar-preview/` redirect here (`site/_redirects`). Page assets (CSS, JS,
images) stay in `site/webinar/`.

- **Registration** asks for name, work email, brokerage and insurance renewal timing (phone, MC number
  and revenue optional). Each one adds a row to the "Webinar Registrations" tab of the recruitment
  team's Google Sheet, emails the registrant their watch link, and emails the team (flagged when
  renewal is within 90 days).
- **"Talk to us"** buttons on both pages open a contact form (replaces the calendar link). Each
  request adds a row to the "Call Requests" tab and emails the team.

Two things go live only after you do them: the Google Sheet connection and the video.

## 1. Connect the Google Sheet (about 10 minutes, once)

1. Create a Google Sheet for the recruitment team, e.g. "TAB Webinar Registrations", and share it with them.
2. In the Sheet: **Extensions → Apps Script**. Delete what's there and paste in
   `scripts/webinar-google-sheet.gs` from this repo.
3. Make up a long random secret (run `openssl rand -hex 24` in Terminal) and paste it as `TOKEN` on line 17. Save.
4. **Deploy → New deployment → Select type: Web app.**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Deploy, approve the Google permissions prompt, and copy the **Web app URL**.
5. Open the Web app URL in a browser. You should see `{"ok":true,"message":"TAB webinar sheet endpoint is running"}`.
6. Cloudflare Pages → **tab-agent-lander → Settings → Variables and Secrets** (Production), add:
   - `WEBINAR_SHEET_URL` = the Web app URL
   - `WEBINAR_SHEET_TOKEN` = the same secret as step 3 (mark it **Encrypted**)
   - `WEBINAR_NOTIFY_EMAIL` = recruitment team emails, comma-separated (optional; defaults to NOTIFY_EMAIL).
     When the internal recruiter takes over from Mark, change it here; no code change needed.
7. Redeploy (Deployments → latest → Retry deployment) so the variables take effect.
8. Register yourself on `/insurance-webinar/` and send a "Talk to us" request. The "Webinar Registrations" and
   "Call Requests" tabs appear with headers; the last two columns ("Follow-up status", "Notes") are for the team.

If the Sheet is ever down or misconfigured, nothing is lost: the team notification emails have every
field and say "Google Sheet: NOT added".

## 2. Add the video

The 43-minute video is too large to host on Cloudflare Pages (25 MB file limit). Upload it to
**YouTube** (public, so it's searchable there too), then put the link in `data-video-url` in
`site/insurance-webinar/watch/index.html`:

```html
<div class="wb-player" id="wb-player" data-video-url="https://youtu.be/XXXXXXXXXXX">
```

YouTube, Vimeo and direct .mp4 links all work, and the chapter list and transcript timestamps become
clickable. Until then the page shows "The video is being uploaded."

Paste these into the YouTube description so the video gets chapters there too:

```
0:00 Intro
1:32 Where Brian started
4:24 The Montgomery ruling
6:39 Before and after the ruling
7:59 Broker, carrier and shipper all named
9:52 The cost of being named in a suit
11:43 Why rates are rising
13:10 Temporary or the new normal?
14:20 TAB's own renewal
17:24 What small brokers are hearing
18:41 Carrying less coverage
20:36 Insurers declining to quote
21:31 If your renewal is 90 days out
22:42 Your four options at renewal
25:25 If small brokerages disappear
27:24 Operating as an agency with TAB
29:07 What TAB's insurance covers
30:53 What an agency owner keeps
33:28 The commission split
36:00 Off your plate on day one
37:44 The Artur Express fleet
38:53 How long the transition takes
40:42 Six months later
42:53 Close
```

## 3. Tracking

- GTM, LinkedIn Insight Tag, Apollo and the Champion portal tracker are on both pages.
- Successful registration pushes `dataLayer` event **`webinar_registration`**. Build GA4 and LinkedIn
  conversions on a GTM Custom Event trigger with that name.
- Opening the contact form pushes **`webinar_contact_open`**; a submitted request pushes
  **`webinar_contact_request`**.
- UTM parameters on the landing URL are saved to the Sheet and the notification emails.
- Preview pages don't push the conversion events and don't write to the Sheet.

## 4. Going live (after client approval)

- Remove the preview banner and `data-preview="true"` on both forms in `site/insurance-webinar/`.
- Make the **watch page indexable** (remove `noindex`) so Google and AI assistants can read the
  transcript. Keep or drop `noindex` on the registration page as you prefer; add whichever pages are
  indexable to `sitemap.xml`.
- Once the YouTube link is in, add `VideoObject` structured data to the watch page.
- Add a menu link to `/insurance-webinar/` on the main page.
- Purge the Cloudflare cache for `/insurance-webinar/`.
