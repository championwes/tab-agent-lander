/* ============================================
   Webinar watch page (/webinar/watch)
   Embeds the video from data-video-url (YouTube, Vimeo or .mp4) and makes
   the chapter list jump to each timestamp.
   ============================================ */

const player = document.getElementById("wb-player");
const videoUrl = (player && player.dataset.videoUrl || "").trim();

function youtubeId(url) {
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
  return m ? m[1] : null;
}
function vimeoId(url) {
  const m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  return m ? m[1] : null;
}

let seek = null;   // (seconds) => void, set once a player is mounted

function mount() {
  if (!player || !videoUrl) {
    document.querySelectorAll("#wb-jump button[data-t], #wb-transcript button[data-t]").forEach((b) => { b.disabled = true; });
    return;
  }
  const yt = youtubeId(videoUrl);
  const vm = !yt && vimeoId(videoUrl);
  let el;

  if (yt) {
    el = document.createElement("iframe");
    el.src = `https://www.youtube-nocookie.com/embed/${yt}?enablejsapi=1&rel=0&modestbranding=1&origin=${encodeURIComponent(location.origin)}`;
    el.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen";
    const send = (func, args) => el.contentWindow.postMessage(JSON.stringify({ event: "command", func, args }), "*");
    seek = (t) => { send("seekTo", [t, true]); send("playVideo", []); };
  } else if (vm) {
    el = document.createElement("iframe");
    el.src = `https://player.vimeo.com/video/${vm}?dnt=1&title=0&byline=0&portrait=0`;
    el.allow = "autoplay; fullscreen; picture-in-picture";
    const send = (method, value) => el.contentWindow.postMessage(JSON.stringify(value === undefined ? { method } : { method, value }), "*");
    seek = (t) => { send("setCurrentTime", t); send("play"); };
  } else {
    el = document.createElement("video");
    el.src = videoUrl;
    el.controls = true;
    el.preload = "metadata";
    el.playsInline = true;
    seek = (t) => { el.currentTime = t; el.play().catch(() => {}); };
  }
  el.title = "TAB webinar: broker liability and your options at renewal";
  player.innerHTML = "";
  player.appendChild(el);
}

mount();

/* Chapter list and transcript timestamps both jump the video. */
document.addEventListener("click", (e) => {
  const btn = e.target.closest("#wb-jump button[data-t], #wb-transcript button[data-t]");
  if (!btn || !seek) return;
  seek(Number(btn.dataset.t));
  player.scrollIntoView({ behavior: "smooth", block: "start" });
});

/* Personal touch for people who just registered on this device. */
try {
  const reg = JSON.parse(localStorage.getItem("tabWebinarRegistered") || "null");
  const greet = document.getElementById("wb-greeting");
  if (reg && reg.firstName && greet) greet.textContent = `You're in, ${reg.firstName}. Enjoy the webinar.`;
} catch { /* ignore */ }

const year = document.getElementById("year");
if (year) year.textContent = new Date().getFullYear();
