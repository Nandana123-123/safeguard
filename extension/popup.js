const $ = (id) => document.getElementById(id);

function show(text, type) {
  const m = $("msg");
  m.textContent = text;
  m.className = "msg show " + (type || "err");
}

async function refresh() {
  const c = await chrome.storage.local.get(["site", "token", "name"]);
  const paired = !!(c.token && c.site);
  $("pairView").style.display = paired ? "none" : "block";
  $("doneView").style.display = paired ? "block" : "none";
  if (paired) {
    $("who").textContent = "Connected for " + (c.name || "your child") + ". Your parent can see that this browser is connected.";
  } else if (c.site) {
    $("site").value = c.site;
  }
}

$("pairBtn").addEventListener("click", async () => {
  const btn = $("pairBtn");
  let site = $("site").value.trim().replace(/\/+$/, "");
  const code = $("code").value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");

  let origin;
  try { origin = new URL(site).origin; } catch (e) { return show("Please type the full website address, starting with http:// or https://"); }
  if (!/^https?:$/.test(new URL(origin).protocol)) return show("The address must start with http:// or https://");
  if (code.length !== 8) return show("The pairing code has 8 letters and numbers.");

  btn.disabled = true;
  btn.textContent = "Connecting...";
  try {
    // Websites other than localhost need your permission once
    const host = new URL(origin).hostname;
    if (host !== "localhost" && host !== "127.0.0.1") {
      const granted = await chrome.permissions.request({ origins: [origin + "/*"] });
      if (!granted) throw new Error("Permission was not given. SAFEGUARD needs it to reach your parent's website.");
    }
    const res = await fetch(origin + "/api/devices/pair", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, label: "Chrome on this computer" })
    });
    let data = {};
    try { data = await res.json(); } catch (e) { /* empty */ }
    if (!res.ok) throw new Error(data.message || "That did not work. Please check the code and try again.");

    await chrome.storage.local.set({
      site: origin,
      token: data.data.device_token,
      safetyId: data.data.safety_id,
      name: data.data.student_name
    });
    await chrome.storage.local.remove(["pending", "last"]);
    $("msg").className = "msg";
    refresh();
  } catch (err) {
    show(err.message || "Could not connect.");
  } finally {
    btn.disabled = false;
    btn.textContent = "Connect this browser";
  }
});

$("openBtn").addEventListener("click", async () => {
  const c = await chrome.storage.local.get(["site", "safetyId"]);
  if (c.site) chrome.tabs.create({ url: c.site + "/student-login.html#sid=" + encodeURIComponent(c.safetyId || "") });
});

$("testBtn").addEventListener("click", async () => {
  show("Running a test. A test alert is sent to your parent, marked as a simulation.", "good");
  const r = await chrome.runtime.sendMessage({ type: "test", severity: "urgent" });
  if (r && r.reason === "revoked") {
    show("Your parent disconnected this browser.");
    refresh();
  }
});

refresh();