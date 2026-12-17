if (!Auth.token()) window.location.href = "parent-login.html";

const list = document.getElementById("list");
const LABELS = { info: "Informational", attention: "Needs attention", urgent: "Urgent safety concern" };

function toast(text) {
  const t = document.getElementById("toast");
  t.textContent = text;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2800);
}
function handleError(err) {
  if (err.status === 401) { Auth.clear(); window.location.href = "parent-login.html"; return; }
  toast(err.message);
}

function render(items) {
  list.innerHTML = "";
  if (items.length === 0) {
    list.innerHTML = '<div class="empty"><div class="big">✅</div><p>No notifications. All is calm.</p></div>';
    return;
  }
  items.forEach(n => {
    const card = document.createElement("div");
    card.className = "notif " + n.level + (n.acknowledged ? " done" : "");

    const top = document.createElement("div");
    top.className = "notif-top";
    const title = document.createElement("h3");
    title.textContent = n.title;
    const badge = document.createElement("span");
    badge.className = "badge badge-" + n.level;
    badge.textContent = LABELS[n.level] || n.level;
    top.append(title, badge);

    const when = document.createElement("div");
    when.className = "when";
    when.textContent = new Date(n.created_at).toLocaleString();

    const msg = document.createElement("p");
    msg.style.margin = "8px 0";
    msg.textContent = n.message;

    const action = document.createElement("div");
    action.className = "action";
    const strong = document.createElement("b");
    strong.textContent = "What you can do: ";
    action.append(strong, document.createTextNode(n.recommendation));

    card.append(top, when, msg, action);

    if (n.acknowledged) {
      const done = document.createElement("span");
      done.className = "badge badge-ok";
      done.textContent = "Acknowledged";
      card.appendChild(done);
    } else {
      const btn = document.createElement("button");
      btn.className = "btn btn-primary btn-small";
      btn.textContent = "Acknowledge";
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          await api("/api/notifications/" + n.id + "/acknowledge", "POST");
          toast("Acknowledged.");
          load();
        } catch (err) { btn.disabled = false; handleError(err); }
      });
      card.appendChild(btn);
    }
    list.appendChild(card);
  });
}

async function load() {
  try {
    const res = await api("/api/notifications");
    render(res.data);
  } catch (err) {
    list.innerHTML = '<div class="empty"><p>Could not load notifications.</p></div>';
    handleError(err);
  }
}

document.getElementById("logoutBtn").addEventListener("click", async () => {
  try { await api("/api/auth/logout", "POST"); } catch { /* ignore */ }
  Auth.clear();
  window.location.href = "parent-login.html";
});

load();
async function loadEvents() {
  const box = document.getElementById("events");
  try {
    const res = await api("/api/safety/events");
    box.innerHTML = "";
    if (res.data.length === 0) {
      box.innerHTML = '<div class="empty"><p>No safety events yet.</p></div>';
      return;
    }
    res.data.forEach(e => {
      const row = document.createElement("div");
      row.className = "contact-row";
      const left = document.createElement("div");
      const name = document.createElement("b");
      name.textContent = e.label + (e.simulated ? " (simulation)" : "");
      const small = document.createElement("div");
      small.style.cssText = "font-size:12.5px;color:var(--muted)";
      small.textContent = e.student_name + " · " + new Date(e.created_at).toLocaleString();
      left.append(name, small);
      const badge = document.createElement("span");
      badge.className = "badge badge-" + e.severity;
      badge.textContent = LABELS[e.severity] || e.severity;
      row.append(left, badge);
      box.appendChild(row);
    });
  } catch (err) {
    box.innerHTML = '<div class="empty"><p>Could not load the history.</p></div>';
  }
}
loadEvents();