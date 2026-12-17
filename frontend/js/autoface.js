// Used by student-login.html when the SAFEGUARD browser extension sends a child here.
// It fills in the Safety ID, asks for Face Lock straight away, and remembers where to go next.
(function () {
  const params = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const sid = (hash.get("sid") || "").toUpperCase();
  const level = params.get("level");
  const next = params.get("next");
  const auto = params.get("auto") === "face";

  // Only our own check-in page is allowed as a destination
  if (next === "check-in" && (level === "urgent" || level === "attention")) {
    try {
      sessionStorage.setItem("sg_next", JSON.stringify({ url: "check-in.html?level=" + level, t: Date.now() }));
    } catch (e) { /* ignore */ }
  }

  const idInput = document.getElementById("safetyId");
  if (idInput && /^SG-[A-Z0-9]{6}$/.test(sid)) {
    idInput.value = sid;
    // Remove the ID from the address bar
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }

  if (!auto) return;

  const msg = document.getElementById("message");
  msg.textContent = "Let's make sure it's you. Use Face Lock to continue. Your PIN works too.";
  msg.className = "alert show alert-info";

  // Wait for passkey.js to show the Face Lock button, then press it
  const started = Date.now();
  const timer = setInterval(() => {
    const box = document.getElementById("faceBox");
    const btn = document.getElementById("faceLoginBtn");
    const ready = box && btn && box.style.display === "block" && /^SG-[A-Z0-9]{6}$/.test(idInput.value);
    if (ready) {
      clearInterval(timer);
      btn.click();
    } else if (Date.now() - started > 4000) {
      clearInterval(timer);
    }
  }, 200);
})();