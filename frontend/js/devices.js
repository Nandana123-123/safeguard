if (!Auth.token() || Auth.user().role === "student") window.location.href = "parent-login.html";

const msg = document.getElementById("message");
const select = document.getElementById("childSelect");
const list = document.getElementById("list");
const makeBtn = document.getElementById("makeCode");
let countdown = null;

function showMsg(text, type) { msg.textContent = text; msg.className = "alert show alert-" + (type || "error"); }
function toast(text) {
  const t = document.getElementById("toast");
  t.textContent = text;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2800);
}
function handle401(err) {
  if (err.status === 401) { Auth.clear(); window.location.href = "parent-login.html"; return true; }
  return false;
}

// ---------- Children ----------
async function loadChildren() {
  try {
    const res = await api("/api/students");
    select.innerHTML = "";
    if (res.data.length === 0) {
      const o = document.createElement("option");
      o.textContent = "Add a child on the Overview page first";
      o.value = "";
      select.appendChild(o);
      makeBtn.disabled = true;
      return;
    }
    res.data.forEach(c => {
      const o = document.createElement("option");
      o.value = c.id;
      o.textContent = c.full_name;
      select.appendChild(o);
    });
  } catch (err) { if (!handle401(err)) showMsg(err.message); }
}

// ---------- Pairing code ----------
function startCountdown(minutes) {
  clearInterval(countdown);
  let left = minutes * 60;
  const wait = document.getElementById("codeWait");
  function tick() {
    if (left <= 0) {
      clearInterval(countdown);
      wait.textContent = "This code has expired. Create a new one.";
      return;
    }
    const m = Math.floor(left / 60), s = String(left % 60).padStart(2, "0");
    wait.textContent = "This code works for " + m + ":" + s + " and only once.";
    left--;
  }
  tick();
  countdown = setInterval(tick, 1000);
}

makeBtn.addEventListener("click", async () => {
  msg.className = "alert";
  if (!select.value) return showMsg("Please choose a child.");
  if (!document.getElementById("informed").checked) return showMsg("Please tell your child about this protection, then tick the box.");

  makeBtn.disabled = true;
  makeBtn.innerHTML = '<span class="spinner"></span>Creating...';
  try {
    const res = await api("/api/devices/pair-code", "POST", { student_id: select.value, child_informed: true });
    document.getElementById("codeText").textContent = res.data.code;
    document.getElementById("siteText").textContent = window.location.origin;
    document.getElementById("codeBox").style.display = "block";
    startCountdown(res.data.expires_in_minutes);
  } catch (err) {
    if (!handle401(err)) showMsg(err.message);
  } finally {
    makeBtn.disabled = false;
    makeBtn.textContent = "Create pairing code";
  }
});

// ---------- Connected browsers ----------
function render(items) {
  list.innerHTML = "";
  if (items.length === 0) {
    list.innerHTML = '<div class="empty"><div class="big">🛡️</div><p>No browsers connected yet.</p></div>';
    return;
  }
  items.forEach(d => {
    const row = document.createElement("div");
    row.className = "contact-row";
    const info = document.createElement("div");
    const name = document.createElement("b");
    name.textContent = d.student_name + " · " + d.label;
    const small = document.createElement("div");
    small.style.cssText = "font-size:12.5px;color:var(--muted)";
    small.textContent = "Connected " + new Date(d.created_at).toLocaleDateString() +
      (d.last_used ? " · Last alert " + new Date(d.last_used).toLocaleString() : " · No alerts so far");
    info.append(name, small);
    const del = document.createElement("button");
    del.className = "btn btn-danger btn-small";
    del.textContent = "Disconnect";
    del.addEventListener("click", async () => {
      if (!confirm("Disconnect this browser? SAFEGUARD will stop checking on it.")) return;
      try {
        await api("/api/devices/" + d.id, "DELETE");
        toast("Browser disconnected.");
        loadDevices();
      } catch (err) { if (!handle401(err)) toast(err.message); }
    });
    row.append(info, del);
    list.appendChild(row);
  });
}

async function loadDevices() {
  try {
    const res = await api("/api/devices");
    render(res.data);
  } catch (err) {
    list.innerHTML = '<div class="empty"><p>Could not load connected browsers.</p></div>';
    handle401(err);
  }
}

document.getElementById("logoutBtn").addEventListener("click", async () => {
  try { await api("/api/auth/logout", "POST"); } catch (e) { /* ignore */ }
  Auth.clear();
  window.location.href = "parent-login.html";
});

loadChildren();
loadDevices();