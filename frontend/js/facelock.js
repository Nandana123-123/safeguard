const role = Auth.user().role;
if (!Auth.token() || !role) window.location.href = "index.html";
const loginPage = role === "student" ? "student-login.html" : "parent-login.html";
document.getElementById("backLink").href = role === "student" ? "student-dashboard.html" : "parent-dashboard.html";

const msg = document.getElementById("message");
const list = document.getElementById("list");
const setupBtn = document.getElementById("setupBtn");

function showMsg(text) { msg.textContent = text; msg.className = "alert show alert-error"; }
function toast(text) {
  const t = document.getElementById("toast");
  t.textContent = text;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 3000);
}
function handle401(err) {
  if (err.status === 401) { Auth.clear(); window.location.href = loginPage; return true; }
  return false;
}

Passkey.supported().then(ok => {
  const box = document.getElementById("supportBox");
  if (ok) {
    box.textContent = "✅ This device supports Face Lock.";
  } else {
    box.textContent = "This device or browser can't use Face Lock right now. Try setting up Windows Hello or a screen lock, or use another device. You can always log in with your " + (role === "student" ? "PIN." : "password.");
    setupBtn.disabled = true;
  }
});

function render(items) {
  list.innerHTML = "";
  if (items.length === 0) {
    list.innerHTML = '<div class="empty"><p>No devices yet.</p></div>';
    return;
  }
  items.forEach(p => {
    const row = document.createElement("div");
    row.className = "pk-row";
    const info = document.createElement("div");
    const name = document.createElement("b");
    name.textContent = "🔐 " + p.device_name;
    const small = document.createElement("small");
    small.textContent = "Added " + new Date(p.created_at).toLocaleDateString() +
      (p.last_used ? " · Last used " + new Date(p.last_used).toLocaleDateString() : " · Not used yet");
    info.append(name, small);
    const del = document.createElement("button");
    del.className = "btn btn-danger btn-small";
    del.textContent = "Remove";
    del.addEventListener("click", async () => {
      if (!confirm("Remove Face Lock from " + p.device_name + "?")) return;
      try {
        await api("/api/passkeys/" + p.id, "DELETE");
        toast("Removed.");
        load();
      } catch (err) { if (!handle401(err)) showMsg(err.message); }
    });
    row.append(info, del);
    list.appendChild(row);
  });
}

async function load() {
  try {
    const res = await api("/api/passkeys");
    render(res.data);
  } catch (err) {
    list.innerHTML = '<div class="empty"><p>Could not load your devices.</p></div>';
    handle401(err);
  }
}

setupBtn.addEventListener("click", async () => {
  msg.className = "alert";
  setupBtn.disabled = true;
  setupBtn.innerHTML = '<span class="spinner"></span>Waiting for your device...';
  try {
    await Passkey.register(document.getElementById("deviceName").value.trim() || "This device");
    document.getElementById("deviceName").value = "";
    toast("Face Lock is on for this device.");
    load();
  } catch (err) {
    if (!handle401(err)) showMsg(Passkey.friendly(err));
  } finally {
    setupBtn.disabled = false;
    setupBtn.textContent = "Turn on Face Lock";
  }
});

load();