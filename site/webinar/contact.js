/* ============================================
   "Talk to us" contact form (webinar pages)
   Any element with [data-contact-open] opens the #talk dialog; a link to
   #talk (e.g. from the confirmation email) opens it on page load.
   Posts to /api/webinar-contact (Google Sheet + team email).
   ============================================ */

(() => {
  const dialog = document.getElementById("talk");
  const form = document.getElementById("contact-form");
  const done = document.getElementById("contact-done");
  const errorBox = document.getElementById("ct-error");
  if (!dialog || !form) return;

  const ATTR_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "li_fat_id", "gclid"];
  const attribution = {};
  try {
    const sp = new URLSearchParams(window.location.search);
    for (const k of ATTR_KEYS) { const v = sp.get(k); if (v) attribution[k] = v; }
  } catch { /* ignore */ }

  function open() {
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    const first = form.hidden ? null : form.querySelector("input:not([tabindex='-1'])");
    if (first) first.focus();
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: "webinar_contact_open" });
  }
  function close() {
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
    if (location.hash === "#talk") history.replaceState(null, "", location.pathname + location.search);
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-contact-open]")) { e.preventDefault(); open(); return; }
    if (e.target.closest("[data-contact-close]")) { e.preventDefault(); close(); return; }
    if (e.target === dialog) close();   // click on the backdrop
  });

  if (location.hash === "#talk") open();

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorBox.hidden = true;
    if (!form.checkValidity()) { form.reportValidity(); return; }

    const data = Object.fromEntries(new FormData(form).entries());
    const isPreview = form.dataset.preview === "true";
    const btn = form.querySelector("button[type=submit]");
    const label = btn.textContent;
    btn.textContent = "Sending…";
    btn.disabled = true;

    try {
      const res = await fetch("/api/webinar-contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, preview: isPreview, attribution, pageUrl: window.location.href }),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);

      window.dataLayer = window.dataLayer || [];
      if (!isPreview) window.dataLayer.push({ event: "webinar_contact_request", form_id: "contact-form" });

      form.hidden = true;
      done.hidden = false;
    } catch {
      btn.textContent = label;
      btn.disabled = false;
      errorBox.textContent = "Something went wrong. Please call 314-714-3408 or email agents@tab-llc.com.";
      errorBox.hidden = false;
    }
  });
})();
