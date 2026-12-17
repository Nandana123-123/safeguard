// After you deploy the backend, this is the live address. Leave it empty when the
// backend serves the website itself (the same address as the pages).
const PRODUCTION_API = "";

const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
const API_BASE = isLocal ? (window.location.port === "8000" ? "" : "http://127.0.0.1:8000") : PRODUCTION_API;

const Auth = {
  save(token, user) {
    localStorage.setItem("sg_token", token);
    localStorage.setItem("sg_user", JSON.stringify(user || {}));
  },
  token() { return localStorage.getItem("sg_token"); },
  user() {
    try { return JSON.parse(localStorage.getItem("sg_user")) || {}; }
    catch { return {}; }
  },
  clear() {
    localStorage.removeItem("sg_token");
    localStorage.removeItem("sg_user");
  }
};

// One function for all backend calls
async function api(path, method = "GET", body = null) {
  const headers = { "Content-Type": "application/json" };
  const token = Auth.token();
  if (token) headers["Authorization"] = "Bearer " + token;

  let response;
  try {
    response = await fetch(API_BASE + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : null
    });
  } catch (err) {
    throw new Error("Cannot reach the server. If the site was idle, please wait up to a minute and try again.");
  }

  let data = {};
  try { data = await response.json(); } catch { /* empty response */ }

  if (!response.ok) {
    let message = data.message || data.detail || "Something went wrong.";
    if (Array.isArray(message)) message = message.map(m => m.msg).join(", ");
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return data;
}

// Accessibility tools are added to every page automatically
(function () {
  const s = document.createElement("script");
  s.src = "js/a11y.js";
  document.head.appendChild(s);
})();