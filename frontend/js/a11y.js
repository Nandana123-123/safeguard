// SAFEGUARD accessibility tools. Loaded on every page by api.js.
(function () {
  const TEXT_KEY = "sg_text_size";
  const CONTRAST_KEY = "sg_high_contrast";
  const SIZES = { normal: 1, large: 1.15, xlarge: 1.3 };

  const CSS = `
    :focus-visible { outline: 3px solid #8b6df0; outline-offset: 3px; border-radius: 6px; }
    .skip-link { position: absolute; left: -9999px; top: 8px; background: #2d3250; color: #fff;
      padding: 10px 16px; border-radius: 10px; z-index: 1000; font-weight: 600; }
    .skip-link:focus { left: 12px; }
    .sg-tools { position: fixed; left: 12px; bottom: 12px; z-index: 500; background: #fff;
      border-radius: 16px; box-shadow: 0 8px 24px rgba(45,50,80,.18); padding: 8px 10px;
      display: flex; gap: 6px; align-items: center; flex-wrap: wrap; font-family: Poppins, Arial, sans-serif; }
    .sg-tools span { font-size: 12px; color: #6b7194; margin-right: 2px; }
    .sg-tools button { border: 2px solid #8b6df0; background: #fff; color: #8b6df0; border-radius: 50px;
      padding: 4px 11px; font-weight: 600; cursor: pointer; font-family: inherit; font-size: 13px; }
    .sg-tools button[aria-pressed="true"] { background: #8b6df0; color: #fff; }
    html.sg-large body, html.sg-xlarge body { font-size: inherit; }
    html.sg-large body { zoom: 1.15; }
    html.sg-xlarge body { zoom: 1.3; }
    html.sg-contrast body { background: #fff !important; color: #000 !important; }
    html.sg-contrast .card, html.sg-contrast .panel, html.sg-contrast .stat,
    html.sg-contrast .sidebar, html.sg-contrast .modal, html.sg-contrast .auth-box,
    html.sg-contrast .notif, html.sg-contrast .lesson {
      background: #fff !important; color: #000 !important; border: 2px solid #000 !important; box-shadow: none !important; }
    html.sg-contrast .side-link.active, html.sg-contrast .side-link:hover {
      background: #ffe066 !important; color: #000 !important; }
    html.sg-contrast .btn-primary { background: #000 !important; color: #fff !important; box-shadow: none !important; }
    html.sg-contrast .btn-outline { background: #fff !important; color: #000 !important; border-color: #000 !important; }
    html.sg-contrast .logo, html.sg-contrast .hello-card, html.sg-contrast .intervene {
      background: #fff !important; color: #000 !important; -webkit-text-fill-color: #000 !important; border: 2px solid #000 !important; }
    html.sg-contrast a { color: #0000aa !important; text-decoration: underline; }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
    }
  `;

  function applyPrefs() {
    const size = localStorage.getItem(TEXT_KEY) || "normal";
    const root = document.documentElement;
    root.classList.toggle("sg-large", size === "large");
    root.classList.toggle("sg-xlarge", size === "xlarge");
    root.classList.toggle("sg-contrast", localStorage.getItem(CONTRAST_KEY) === "on");
    document.querySelectorAll("[data-size]").forEach(b => {
      b.setAttribute("aria-pressed", String(b.dataset.size === size));
    });
    const contrastBtn = document.getElementById("sgContrast");
    if (contrastBtn) {
      contrastBtn.setAttribute("aria-pressed", String(localStorage.getItem(CONTRAST_KEY) === "on"));
    }
  }

  function addSkipLink() {
    const target = document.querySelector("main, .page-narrow, .student-wrap, .auth-page, .dash");
    if (!target) return;
    if (!target.id) target.id = "sg-content";
    target.setAttribute("tabindex", "-1");
    const link = document.createElement("a");
    link.className = "skip-link";
    link.href = "#" + target.id;
    link.textContent = "Skip to main content";
    document.body.insertBefore(link, document.body.firstChild);
  }

  function addTools() {
    const bar = document.createElement("div");
    bar.className = "sg-tools";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Accessibility options");

    const label = document.createElement("span");
    label.textContent = "Text size:";
    bar.appendChild(label);

    [["normal", "A", "Normal text size"], ["large", "A+", "Large text"], ["xlarge", "A++", "Extra large text"]]
      .forEach(([key, text, aria]) => {
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.size = key;
        b.textContent = text;
        b.setAttribute("aria-label", aria);
        b.addEventListener("click", () => { localStorage.setItem(TEXT_KEY, key); applyPrefs(); });
        bar.appendChild(b);
      });

    const contrast = document.createElement("button");
    contrast.type = "button";
    contrast.id = "sgContrast";
    contrast.textContent = "High contrast";
    contrast.setAttribute("aria-label", "High contrast colours");
    contrast.addEventListener("click", () => {
      const on = localStorage.getItem(CONTRAST_KEY) === "on";
      localStorage.setItem(CONTRAST_KEY, on ? "off" : "on");
      applyPrefs();
    });
    bar.appendChild(contrast);

    document.body.appendChild(bar);
  }

  function labelAndAnnounce() {
    // Messages and notices are read aloud by screen readers
    document.querySelectorAll(".toast").forEach(t => {
      t.setAttribute("role", "status");
      t.setAttribute("aria-live", "polite");
    });
    document.querySelectorAll(".alert, #message, #quizResult, #result, #moodReply").forEach(el => {
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
    });
    // Label the side menu so it is announced as navigation
    document.querySelectorAll(".sidebar").forEach(s => s.setAttribute("aria-label", "Main menu"));
    // Give the mood buttons a pressed state
    document.querySelectorAll(".mood-btn").forEach(b => b.setAttribute("aria-pressed", "false"));
    document.addEventListener("click", (e) => {
      const mood = e.target.closest && e.target.closest(".mood-btn");
      if (!mood) return;
      document.querySelectorAll(".mood-btn").forEach(b => b.setAttribute("aria-pressed", String(b === mood)));
    });
    // Icon-only buttons need a name
    document.querySelectorAll("button").forEach(b => {
      if (!b.getAttribute("aria-label") && !b.textContent.trim()) b.setAttribute("aria-label", "Button");
    });
  }

  function closeModalWithEscape() {
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      document.querySelectorAll(".modal-bg.open").forEach(m => m.classList.remove("open"));
    });
  }

  function init() {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);
    addSkipLink();
    addTools();
    labelAndAnnounce();
    closeModalWithEscape();
    applyPrefs();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();