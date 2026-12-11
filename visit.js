/*
 * Visit counter (GoatCounter, https://sunpath.goatcounter.com).
 * Our own call to GoatCounter's /count pixel instead of its count.js, which would also send the full
 * page address (on the main page: the chosen coordinates). Sent: page path (+ shown language on the
 * main page), referring page (only its path when it is this site), title and screen size.
 * No cookies or storage. Off outside the live site, so local tests never count.
 * Main page: app.js calls countVisit(lang) once the language is known.
 * Static pages: <script src="visit.js" data-count defer> counts on load.
 */
(function () {
  "use strict";

  function countVisit(lang) {
    if (location.hostname !== "jgomezsa.github.io") return;
    let ref = document.referrer;
    try { const u = new URL(ref); if (u.origin === location.origin) ref = u.origin + u.pathname; } catch { ref = ""; }
    const q = new URLSearchParams({
      p: location.pathname + (lang ? "?lang=" + lang : ""),
      t: document.title,
      r: ref,
      s: [screen.width, screen.height, window.devicePixelRatio || 1].join(","),
      rnd: Math.random().toString(36).slice(2),
    });
    if (navigator.webdriver) q.set("b", "153");
    new Image().src = "https://sunpath.goatcounter.com/count?" + q;
  }

  window.countVisit = countVisit;
  const me = document.currentScript;
  if (me && me.hasAttribute("data-count")) countVisit();
})();
