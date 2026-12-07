/* ============================================
   Webinar registration (/webinar)
   Posts to /api/webinar (Google Sheet + emails), then sends the
   visitor to the watch page.
   ============================================ */

/* The review preview (/webinar-preview) marks its form data-preview="true": signups get the
   confirmation email but skip the Google Sheet and team notification. */

/* UTM + click IDs from the landing URL, so the recruitment team sees the source. */
const ATTRIBUTION = (() => {
  try {
    const sp = new URLSearchParams(window.location.search);
    const out = {};
    for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "li_fat_id", "gclid"]) {
      const v = sp.get(k);
      if (v) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
})();

const form = document.getElementById("webinar-form");
const errorBox = document.getElementById("wb-error");

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.hidden = false;
}

if (form) {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorBox.hidden = true;

    // Let the browser flag empty required fields and bad emails.
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const data = Object.fromEntries(new FormData(form).entries());
    const isPreview = form.dataset.preview === "true";
    const watchUrl = form.dataset.watchUrl || "/webinar/watch/";
    const btn = form.querySelector("button[type=submit]");
    const label = btn.textContent;
    btn.textContent = "One moment…";
    btn.disabled = true;

    try {
      const res = await fetch("/api/webinar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...data,
          preview: isPreview,
          attribution: ATTRIBUTION,
          pageUrl: window.location.href,
          submittedAt: new Date().toISOString(),
        }),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);

      try {
        localStorage.setItem("tabWebinarRegistered", JSON.stringify({ firstName: data.firstName || "", at: Date.now() }));
      } catch { /* private mode: the watch page still works */ }

      // Conversion signal for GTM / GA4 / LinkedIn (built on this event in GTM).
      window.dataLayer = window.dataLayer || [];
      if (!isPreview) window.dataLayer.push({ event: "webinar_registration", form_id: "webinar-form" });

      // Give tags a moment to fire before leaving the page.
      setTimeout(() => { window.location.href = watchUrl; }, 300);
    } catch (err) {
      btn.textContent = label;
      btn.disabled = false;
      showError("Something went wrong. Please try again, or email agents@tab-llc.com and we'll send you the link.");
    }
  });
}

const year = document.getElementById("year");
if (year) year.textContent = new Date().getFullYear();
