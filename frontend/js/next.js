// Used by student-dashboard.html. If the child came from the browser extension,
// go straight to the check-in page. The request is only valid for 10 minutes.
(function () {
  try {
    const raw = sessionStorage.getItem("sg_next");
    if (!raw || !Auth.token()) return;
    sessionStorage.removeItem("sg_next");
    const saved = JSON.parse(raw);
    const fresh = Date.now() - saved.t < 10 * 60 * 1000;
    if (fresh && /^check-in\.html\?level=(urgent|attention)$/.test(saved.url)) {
      window.location.replace(saved.url);
    }
  } catch (e) { /* ignore */ }
})();