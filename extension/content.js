// Runs on search sites and AI chat sites.
// It checks text on this device with safety.js. The text itself is never stored or sent.
// Only a category and a level go to the background script.

(function () {
  const host = location.hostname;

  const SEARCH_RULES = [
    { host: /(^|\.)google\.[a-z.]+$/, path: "/search", param: "q" },
    { host: /(^|\.)bing\.com$/, path: "/search", param: "q" },
    { host: /(^|\.)duckduckgo\.com$/, path: "/", param: "q" },
    { host: /(^|\.)search\.yahoo\.com$/, path: "/search", param: "p" },
    { host: /(^|\.)youtube\.com$/, path: "/results", param: "search_query" },
    { host: /(^|\.)search\.brave\.com$/, path: "/search", param: "q" },
    { host: /(^|\.)ecosia\.org$/, path: "/search", param: "q" }
  ];
  const AI_HOST = /(^|\.)(chatgpt\.com|chat\.openai\.com|gemini\.google\.com|claude\.ai|copilot\.microsoft\.com|perplexity\.ai|character\.ai|poe\.com|chat\.deepseek\.com|grok\.com|meta\.ai)$/;

  const searchRule = SEARCH_RULES.find(r => r.host.test(host));
  const isAI = AI_HOST.test(host);

  // Do not check the same words twice within a minute
  const recent = new Map();
  function alreadyChecked(text) {
    const key = text.length + ":" + text.slice(0, 40);
    const now = Date.now();
    for (const [k, t] of recent) if (now - t > 60000) recent.delete(k);
    if (recent.has(key)) return true;
    recent.set(key, now);
    return false;
  }

  function check(text) {
    if (!text) return;
    text = String(text).slice(0, 1000);
    if (alreadyChecked(text)) return;
    const result = sgClassify(text);
    if (result.severity === "none") return;
    try {
      chrome.runtime.sendMessage({ type: "concern", category: result.category, severity: result.severity });
    } catch (e) { /* the extension was reloaded; nothing to do */ }
  }

  // ---------- 1. Search pages: read the search words from the address ----------
  if (searchRule) {
    let lastHref = "";
    function readSearch() {
      if (location.href === lastHref) return;
      lastHref = location.href;
      if (searchRule.path !== "/" && !location.pathname.startsWith(searchRule.path)) return;
      const q = new URLSearchParams(location.search).get(searchRule.param);
      if (q) check(q);
    }
    readSearch();
    setInterval(readSearch, 1500); // search sites often change the page without reloading
  }

  // ---------- 2. AI chat sites: check the message when it is sent ----------
  if (isAI) {
    let lastEditable = null;

    function isEditable(el) {
      if (!el || !el.tagName) return false;
      if (el.tagName === "TEXTAREA") return true;
      if (el.tagName === "INPUT") return /^(text|search)$/i.test(el.type || "text");
      return !!el.isContentEditable;
    }
    function readText(el) {
      if (!el) return "";
      if (typeof el.value === "string") return el.value;
      return el.innerText || el.textContent || "";
    }

    document.addEventListener("focusin", (e) => {
      if (isEditable(e.target)) lastEditable = e.target;
    }, true);

    // Enter key (Shift+Enter is a new line, so it is ignored)
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
      const el = isEditable(document.activeElement) ? document.activeElement : lastEditable;
      check(readText(el));
    }, true);

    // Send button
    document.addEventListener("click", (e) => {
      const b = e.target && e.target.closest ? e.target.closest("button, [role='button']") : null;
      if (!b) return;
      const label = [b.getAttribute("aria-label"), b.getAttribute("data-testid"), b.getAttribute("title"), b.type]
        .filter(Boolean).join(" ").toLowerCase();
      if (/send|submit|ask|search/.test(label)) check(readText(lastEditable));
    }, true);
  }
})();