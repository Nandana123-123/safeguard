// Makes call buttons work on every device.
// On a phone, the tel: link dials directly.
// On a laptop or computer, we show the number with a Copy button instead.
(function () {
  const isPhone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  let box = null;

  function number(href) {
    return decodeURIComponent(href.replace(/^tel:/i, "")).trim();
  }

  function copy(text, btn) {
    const done = () => { btn.textContent = "Copied ✓"; setTimeout(() => (btn.textContent = "Copy number"), 2000); };
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    const t = document.createElement("textarea");
    t.value = text;
    document.body.appendChild(t);
    t.select();
    try { document.execCommand("copy"); done(); } catch (e) { /* ignore */ }
    t.remove();
  }

  function buildBox() {
    const wrap = document.createElement("div");
    wrap.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);" +
      "background:#fff;border-radius:20px;box-shadow:0 10px 30px rgba(91,109,240,.25);" +
      "padding:18px 22px;z-index:999;max-width:92vw;text-align:center;font-family:Poppins,sans-serif;";

    const title = document.createElement("div");
    title.style.cssText = "font-size:14px;color:#6b7194;margin-bottom:4px;";
    title.textContent = "To call this number, use your phone:";

    const num = document.createElement("div");
    num.className = "call-num";
    num.style.cssText = "font-size:30px;font-weight:700;letter-spacing:2px;color:#2b4fa3;margin-bottom:12px;";

    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:10px;justify-content:center;flex-wrap:wrap;";

    const copyBtn = document.createElement("button");
    copyBtn.textContent = "Copy number";
    copyBtn.style.cssText = "background:linear-gradient(135deg,#5b8def,#8b6df0);color:#fff;border:none;border-radius:50px;padding:9px 18px;font-weight:600;cursor:pointer;font-family:inherit;";
    copyBtn.addEventListener("click", () => copy(num.textContent, copyBtn));

    const closeBtn = document.createElement("button");
    closeBtn.textContent = "Close";
    closeBtn.style.cssText = "background:#fff;color:#8b6df0;border:2px solid #8b6df0;border-radius:50px;padding:7px 16px;font-weight:600;cursor:pointer;font-family:inherit;";
    closeBtn.addEventListener("click", () => wrap.remove());

    row.append(copyBtn, closeBtn);
    wrap.append(title, num, row);
    return { wrap, num };
  }

  function show(text) {
    if (box) box.wrap.remove();
    box = buildBox();
    box.num.textContent = text;
    document.body.appendChild(box.wrap);
  }

  // Works for links added later too (for example, the trusted circle list)
  document.addEventListener("click", (e) => {
    const link = e.target && e.target.closest ? e.target.closest('a[href^="tel:"]') : null;
    if (!link || isPhone) return;
    e.preventDefault();
    show(number(link.getAttribute("href")));
  }, true);
})();